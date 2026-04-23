import type {
  Brief,
  Listing,
  Player,
  RoomState,
  RoundResult,
  ScoreBreakdown,
  SubmissionStatus,
} from '@car-hunt/shared';
import { generateBrief } from '../game/briefs.js';
import { scoreListingProvisional, applyComparison, type PlayerEntry } from '../game/scoring.js';
import { logger } from '../logger.js';

const MAX_PLAYERS = 4;
const TOTAL_ROUNDS = 5;

type EmitFn = (event: string, payload: unknown) => void;

export class Room {
  readonly code: string;
  private readonly emit: EmitFn;

  private players = new Map<string, Player>();
  private hostId: string;
  private phase: RoomState['phase'] = 'LOBBY';
  private roundDurationSec: number;
  private currentRound = 0;
  private brief: Brief | null = null;
  private roundEndsAt: number | null = null;
  private submissions = new Map<string, SubmissionStatus>();
  private roundTimer: NodeJS.Timeout | null = null;
  private history: RoundResult[] = [];
  private lastRoundResult: RoundResult | null = null;
  private recentBriefCategories: string[] = [];

  constructor(opts: { code: string; hostId: string; roundDurationSec: number; emit: EmitFn }) {
    this.code = opts.code;
    this.hostId = opts.hostId;
    this.roundDurationSec = opts.roundDurationSec;
    this.emit = opts.emit;
  }

  // ========== Players ==========

  addPlayer(id: string, name: string): { ok: true } | { ok: false; error: string } {
    // Idempotent: if the same socket is already in the room, don't duplicate.
    // This covers React StrictMode double-mount in dev and auto-rejoin on refresh.
    if (this.players.has(id)) {
      return { ok: true };
    }
    if (this.phase !== 'LOBBY') return { ok: false, error: 'La partie a déjà commencé' };
    if (this.players.size >= MAX_PLAYERS) return { ok: false, error: 'Partie pleine (4 joueurs max)' };
    if ([...this.players.values()].some(p => p.name.toLowerCase() === name.toLowerCase())) {
      return { ok: false, error: 'Nom déjà pris dans cette partie' };
    }
    this.players.set(id, {
      id,
      name,
      isHost: id === this.hostId,
      connected: true,
      totalScore: 0,
    });
    this.broadcastState();
    return { ok: true };
  }

  removePlayer(id: string): void {
    const wasPlayer = this.players.has(id);
    this.players.delete(id);
    if (!wasPlayer) return;

    // Host migration
    if (id === this.hostId && this.players.size > 0) {
      const next = this.players.values().next().value!;
      this.hostId = next.id;
      const updated = { ...next, isHost: true };
      this.players.set(next.id, updated);
    }
    this.broadcastState();
  }

  isEmpty(): boolean {
    return this.players.size === 0;
  }

  // ========== Game flow ==========

  start(requesterId: string): { ok: true } | { ok: false; error: string } {
    if (requesterId !== this.hostId) return { ok: false, error: "Seul l'hôte peut lancer" };
    if (this.phase !== 'LOBBY') return { ok: false, error: 'Partie déjà en cours' };
    if (this.players.size < 2) return { ok: false, error: 'Au moins 2 joueurs requis' };
    this.startNextRound();
    return { ok: true };
  }

  private startNextRound(): void {
    this.currentRound += 1;
    this.phase = 'ROUND';
    this.brief = generateBrief(this.recentBriefCategories);
    this.recentBriefCategories = [this.brief.category, ...this.recentBriefCategories].slice(0, 3);
    this.submissions.clear();
    for (const p of this.players.values()) {
      this.submissions.set(p.id, { state: 'idle' });
    }
    this.roundEndsAt = Date.now() + this.roundDurationSec * 1000;

    this.clearTimer();
    this.roundTimer = setTimeout(() => this.endRound('timer'), this.roundDurationSec * 1000);

    this.emit('round:started', {
      brief: this.brief,
      roundEndsAt: this.roundEndsAt,
      currentRound: this.currentRound,
    });
    this.broadcastState();
    logger.info({ room: this.code, round: this.currentRound, category: this.brief.category }, 'round started');
  }

  nextRound(requesterId: string): { ok: true } | { ok: false; error: string } {
    if (requesterId !== this.hostId) return { ok: false, error: "Seul l'hôte peut passer" };
    if (this.phase !== 'RECAP') return { ok: false, error: 'Pas le bon moment' };
    if (this.currentRound >= TOTAL_ROUNDS) {
      this.endGame();
      return { ok: true };
    }
    this.startNextRound();
    return { ok: true };
  }

  /**
   * Reset the room for a new game with the same players.
   * Only the host can trigger this, and only when the game is finished.
   */
  rematch(requesterId: string): { ok: true } | { ok: false; error: string } {
    if (requesterId !== this.hostId) return { ok: false, error: "Seul l'hôte peut relancer" };
    if (this.phase !== 'PODIUM') return { ok: false, error: 'La partie n\'est pas encore finie' };
    if (this.players.size < 2) return { ok: false, error: 'Au moins 2 joueurs requis' };

    // Reset game state but keep players in place
    this.phase = 'LOBBY';
    this.currentRound = 0;
    this.brief = null;
    this.roundEndsAt = null;
    this.submissions.clear();
    this.history = [];
    this.lastRoundResult = null;
    this.recentBriefCategories = [];
    this.clearTimer();
    // Reset player scores but keep them connected
    for (const [id, p] of this.players) {
      this.players.set(id, { ...p, totalScore: 0 });
    }
    this.broadcastState();
    logger.info({ room: this.code }, 'rematch triggered');
    return { ok: true };
  }

  // ========== Submissions ==========

  setSubmissionStatus(playerId: string, status: SubmissionStatus): void {
    if (!this.players.has(playerId)) return;
    if (this.phase !== 'ROUND') return;
    this.submissions.set(playerId, status);
    this.emit('round:submission_update', { playerId, status });
    this.broadcastState();

    // All done? end the round early.
    if (this.allSubmissionsFinal()) {
      this.endRound('all_submitted');
    }
  }

  getSubmissionStatus(playerId: string): SubmissionStatus | undefined {
    return this.submissions.get(playerId);
  }

  canSubmit(playerId: string): boolean {
    if (this.phase !== 'ROUND') return false;
    const current = this.submissions.get(playerId);
    if (!current) return false;
    // Allow retry from error, but not overwrite a done submission.
    return current.state === 'idle' || current.state === 'error';
  }

  private allSubmissionsFinal(): boolean {
    for (const p of this.players.values()) {
      const s = this.submissions.get(p.id);
      if (!s) return false;
      if (s.state !== 'done' && s.state !== 'error') return false;
    }
    return true;
  }

  applyListing(playerId: string, listing: Listing): ScoreBreakdown | null {
    if (!this.brief) return null;
    // Phase 1: compute provisional score (coherence + criteria, no comparison yet).
    // The full score with comparison is computed at end-of-round.
    const score = scoreListingProvisional(listing, this.brief);
    this.setSubmissionStatus(playerId, { state: 'done', listing, score });
    return score;
  }

  // ========== End round / game ==========

  private endRound(reason: 'timer' | 'all_submitted'): void {
    if (this.phase !== 'ROUND') return;
    this.clearTimer();
    this.phase = 'RECAP';

    const result: RoundResult = {
      roundNumber: this.currentRound,
      brief: this.brief!,
      submissions: {},
      ranking: [],
    };

    // Collect provisional entries for all players (non-submitters get an empty listing/score)
    const entries: PlayerEntry[] = [];
    for (const p of this.players.values()) {
      const s = this.submissions.get(p.id);
      if (s && s.state === 'done') {
        entries.push({ playerId: p.id, listing: s.listing, breakdown: s.score });
      } else {
        // No valid submission: zero everywhere.
        const emptyListing: Listing = {
          sourceUrl: '',
          domain: '',
          title: null,
          price: null,
          mileage: null,
          year: null,
          power: null,
          fuel: 'unknown',
          gearbox: 'unknown',
          brand: null,
          model: null,
          version: null,
          color: null,
          displacement: null,
          doors: null,
          seats: null,
          owners: null,
          co2: null,
          consumption: null,
          location: null,
          sellerType: 'unknown',
          imageUrl: null,
          images: [],
          manual: false,
          extractionMethod: 'manual',
        };
        const emptyScore: ScoreBreakdown = {
          total: 0, coherence: 0, criteria: 0, comparison: 0,
          price: 0, mileage: 0, year: 0, power: 0,
          compPrice: 0, compMileage: 0, compYear: 0, compPower: 0, compEquipment: 0,
          notes: ['Aucune annonce soumise à temps'],
          comparisonNotes: [],
          provisional: false,
        };
        entries.push({ playerId: p.id, listing: emptyListing, breakdown: emptyScore });
      }
    }

    // Only players who actually submitted take part in the comparison.
    const realEntries = entries.filter(e => e.listing.sourceUrl !== '');
    applyComparison(realEntries);

    // Assemble final submissions map
    for (const e of entries) {
      result.submissions[e.playerId] = { listing: e.listing, score: e.breakdown };
      const player = this.players.get(e.playerId);
      if (player) {
        const updated = { ...player, totalScore: player.totalScore + e.breakdown.total };
        this.players.set(e.playerId, updated);
      }
    }

    result.ranking = Object.entries(result.submissions)
      .map(([playerId, e]) => ({ playerId, score: e.score.total }))
      .sort((a, b) => b.score - a.score);

    this.lastRoundResult = result;
    this.history.push(result);

    this.emit('round:ended', result);
    this.broadcastState();
    logger.info({ room: this.code, round: this.currentRound, reason }, 'round ended');
  }

  private endGame(): void {
    this.phase = 'PODIUM';
    const ranking = [...this.players.values()]
      .map(p => ({ playerId: p.id, score: p.totalScore }))
      .sort((a, b) => b.score - a.score);
    this.emit('game:ended', { history: this.history, ranking });
    this.broadcastState();
    logger.info({ room: this.code }, 'game ended');
  }

  private clearTimer(): void {
    if (this.roundTimer) {
      clearTimeout(this.roundTimer);
      this.roundTimer = null;
    }
  }

  destroy(): void {
    this.clearTimer();
  }

  // ========== State broadcast ==========

  toState(): RoomState {
    const submissions: Record<string, SubmissionStatus> = {};
    for (const [id, s] of this.submissions) submissions[id] = s;
    return {
      code: this.code,
      phase: this.phase,
      players: [...this.players.values()],
      hostId: this.hostId,
      roundDurationSec: this.roundDurationSec,
      currentRound: this.currentRound,
      totalRounds: TOTAL_ROUNDS,
      brief: this.brief,
      roundEndsAt: this.roundEndsAt,
      submissions,
      lastRoundResult: this.lastRoundResult,
      history: this.history,
    };
  }

  broadcastState(): void {
    this.emit('room:state', this.toState());
  }
}
