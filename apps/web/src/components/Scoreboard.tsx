'use client';

import type { RoomState, RoundResult } from '@car-hunt/shared';
import { getSocket } from '@/lib/socket';
import { BriefCard } from './BriefCard';
import { ListingCard } from './ListingCard';
import { useState } from 'react';

export function Scoreboard({ state, mySocketId }: { state: RoomState; mySocketId: string | null }) {
  const result = state.lastRoundResult;
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const isHost = mySocketId === state.hostId;
  const isLastRound = state.currentRound >= state.totalRounds;

  if (!result) return <div className="panel p-4">Récap en cours…</div>;

  const players = Object.fromEntries(state.players.map(p => [p.id, p]));

  const cumulative = [...state.players].sort((a, b) => b.totalScore - a.totalScore);

  function next() {
    setError(null);
    setBusy(true);
    getSocket().emit('round:next', res => {
      setBusy(false);
      if (!res.ok) setError(res.error);
    });
  }

  return (
    <div className="space-y-6">
      <BriefCard brief={result.brief} currentRound={result.roundNumber} totalRounds={state.totalRounds} />

      <div>
        <h3 className="font-bold text-lg mb-3">Annonces de la manche</h3>
        <div className="grid md:grid-cols-2 gap-4">
          {result.ranking.map((r, idx) => {
            const entry = result.submissions[r.playerId]!;
            const player = players[r.playerId];
            return (
              <ListingCard
                key={r.playerId}
                listing={entry.listing}
                score={entry.score}
                playerName={player?.name ?? '?'}
                highlight={idx === 0}
              />
            );
          })}
        </div>
      </div>

      <div className="panel p-5 space-y-3">
        <h3 className="font-bold text-lg">Classement cumulé</h3>
        <ol className="space-y-2">
          {cumulative.map((p, i) => (
            <li key={p.id} className="flex justify-between items-center bg-panel2 rounded-lg px-3 py-2 border border-border">
              <span className="flex items-center gap-3">
                <span className="w-6 text-center text-muted tabular-nums">{i + 1}</span>
                <span className="font-semibold">{p.name}</span>
                {p.id === mySocketId && <span className="tag">toi</span>}
              </span>
              <span className="font-mono text-lg tabular-nums text-accent2">{p.totalScore.toFixed(1)}</span>
            </li>
          ))}
        </ol>
      </div>

      {isHost ? (
        <button className="btn btn-primary w-full text-lg py-3" onClick={next} disabled={busy}>
          {isLastRound ? 'Voir le podium 🏆' : 'Manche suivante →'}
        </button>
      ) : (
        <div className="panel p-3 text-center text-muted">En attente de l&apos;hôte…</div>
      )}
      {error && <div className="panel p-3 border-accent text-accent">{error}</div>}
    </div>
  );
}
