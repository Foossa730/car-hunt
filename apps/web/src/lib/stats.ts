'use client';

import type { Listing, RoundResult } from '@car-hunt/shared';

const HISTORY_KEY = 'car-hunt-history';
const MAX_HISTORY = 50;

export interface GameRecord {
  id: string;                    // timestamp-based
  playedAt: number;              // epoch ms
  myPlayerId: string;
  myName: string;
  myFinalScore: number;
  myPlace: number;               // 1..N
  totalPlayers: number;
  opponents: { name: string; score: number }[];
  rounds: {
    briefCategory: string;
    briefContext: string;
    myScore: number;
    myListingTitle: string | null;
    myListingBrand: string | null;
    myListingImage: string | null;
    myListingUrl: string;
    hardKill?: string;
  }[];
  won: boolean;
}

export interface PlayerStats {
  gamesPlayed: number;
  gamesWon: number;
  totalRounds: number;
  avgScorePerRound: number;
  bestFinalScore: number;
  bestCategory: { category: string; avgScore: number } | null;
  favoriteBrand: { brand: string; count: number } | null;
  hardKills: number;
  lastPlayed: number | null;
}

// ========= read / write =========

export function getHistory(): GameRecord[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = localStorage.getItem(HISTORY_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveGame(record: GameRecord): void {
  if (typeof window === 'undefined') return;
  const list = getHistory();
  list.unshift(record);
  const trimmed = list.slice(0, MAX_HISTORY);
  try {
    localStorage.setItem(HISTORY_KEY, JSON.stringify(trimmed));
  } catch {
    // quota exceeded → keep fewer entries
    try {
      localStorage.setItem(HISTORY_KEY, JSON.stringify(trimmed.slice(0, 10)));
    } catch { /* give up silently */ }
  }
}

export function clearHistory(): void {
  if (typeof window === 'undefined') return;
  localStorage.removeItem(HISTORY_KEY);
}

// ========= build a record from a finished game =========

export function buildGameRecord(opts: {
  myPlayerId: string;
  myName: string;
  players: { id: string; name: string; totalScore: number }[];
  history: RoundResult[];
}): GameRecord {
  const ranked = [...opts.players].sort((a, b) => b.totalScore - a.totalScore);
  const me = ranked.find(p => p.id === opts.myPlayerId);
  const myPlace = me ? ranked.findIndex(p => p.id === opts.myPlayerId) + 1 : opts.players.length;
  const opponents = ranked
    .filter(p => p.id !== opts.myPlayerId)
    .map(p => ({ name: p.name, score: p.totalScore }));

  const rounds: GameRecord['rounds'] = opts.history.map(r => {
    const mine = r.submissions[opts.myPlayerId];
    const l: Listing | null = mine?.listing ?? null;
    return {
      briefCategory: r.brief.category,
      briefContext: r.brief.context,
      myScore: mine?.score.total ?? 0,
      myListingTitle: l?.title ?? null,
      myListingBrand: l?.brand ?? null,
      myListingImage: l?.imageUrl ?? (l?.images?.[0] ?? null),
      myListingUrl: l?.sourceUrl ?? '',
      hardKill: mine?.score.coherenceHardKill,
    };
  });

  return {
    id: `g-${Date.now()}`,
    playedAt: Date.now(),
    myPlayerId: opts.myPlayerId,
    myName: opts.myName,
    myFinalScore: me?.totalScore ?? 0,
    myPlace,
    totalPlayers: opts.players.length,
    opponents,
    rounds,
    won: myPlace === 1,
  };
}

// ========= stats =========

export function computeStats(history: GameRecord[]): PlayerStats {
  if (history.length === 0) {
    return {
      gamesPlayed: 0,
      gamesWon: 0,
      totalRounds: 0,
      avgScorePerRound: 0,
      bestFinalScore: 0,
      bestCategory: null,
      favoriteBrand: null,
      hardKills: 0,
      lastPlayed: null,
    };
  }

  const gamesPlayed = history.length;
  const gamesWon = history.filter(h => h.won).length;

  const allRounds = history.flatMap(h => h.rounds);
  const totalRounds = allRounds.length;
  const avgScorePerRound = totalRounds === 0 ? 0 :
    Math.round((allRounds.reduce((s, r) => s + r.myScore, 0) / totalRounds) * 10) / 10;

  const bestFinalScore = Math.max(...history.map(h => h.myFinalScore), 0);

  // Best category = category where average score is highest (min 2 plays)
  const byCategory = new Map<string, number[]>();
  for (const r of allRounds) {
    if (!byCategory.has(r.briefCategory)) byCategory.set(r.briefCategory, []);
    byCategory.get(r.briefCategory)!.push(r.myScore);
  }
  let bestCategory: PlayerStats['bestCategory'] = null;
  for (const [cat, scores] of byCategory) {
    if (scores.length < 2) continue;
    const avg = scores.reduce((a, b) => a + b, 0) / scores.length;
    if (!bestCategory || avg > bestCategory.avgScore) {
      bestCategory = { category: cat, avgScore: Math.round(avg * 10) / 10 };
    }
  }

  // Favorite brand
  const brandCounts = new Map<string, number>();
  for (const r of allRounds) {
    if (r.myListingBrand) {
      const b = r.myListingBrand;
      brandCounts.set(b, (brandCounts.get(b) ?? 0) + 1);
    }
  }
  let favoriteBrand: PlayerStats['favoriteBrand'] = null;
  for (const [brand, count] of brandCounts) {
    if (!favoriteBrand || count > favoriteBrand.count) {
      favoriteBrand = { brand, count };
    }
  }

  const hardKills = allRounds.filter(r => r.hardKill).length;
  const lastPlayed = history[0]!.playedAt;

  return {
    gamesPlayed,
    gamesWon,
    totalRounds,
    avgScorePerRound,
    bestFinalScore,
    bestCategory,
    favoriteBrand,
    hardKills,
    lastPlayed,
  };
}
