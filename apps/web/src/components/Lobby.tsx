'use client';

import type { RoomState } from '@car-hunt/shared';
import { getSocket } from '@/lib/socket';
import { useState } from 'react';

export function Lobby({ state, mySocketId }: { state: RoomState; mySocketId: string | null }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const isHost = mySocketId === state.hostId;
  const canStart = state.players.length >= 2;

  function start() {
    setError(null);
    setBusy(true);
    getSocket().emit('room:start', res => {
      setBusy(false);
      if (!res.ok) setError(res.error);
    });
  }

  return (
    <div className="space-y-6">
      <div className="panel p-6 space-y-2 text-center">
        <div className="text-sm text-muted uppercase tracking-widest">Code de la partie</div>
        <div className="text-5xl font-mono font-extrabold tracking-widest text-accent2">{state.code}</div>
        <div className="text-sm text-muted">Partage ce code avec tes potes (4 joueurs max)</div>
      </div>

      <div className="panel p-6 space-y-4">
        <h2 className="text-xl font-bold">Joueurs ({state.players.length}/4)</h2>
        <ul className="grid sm:grid-cols-2 gap-3">
          {state.players.map(p => (
            <li key={p.id} className="flex items-center gap-3 bg-panel2 rounded-lg px-3 py-2 border border-border">
              <span className={`h-2 w-2 rounded-full ${p.connected ? 'bg-green-400' : 'bg-gray-600'}`} />
              <span className="font-semibold">{p.name}</span>
              {p.isHost && <span className="tag">hôte</span>}
              {p.id === mySocketId && <span className="tag">toi</span>}
            </li>
          ))}
          {Array.from({ length: 4 - state.players.length }).map((_, i) => (
            <li key={`empty-${i}`} className="bg-panel2/50 rounded-lg px-3 py-2 border border-dashed border-border text-muted italic">
              En attente…
            </li>
          ))}
        </ul>

        <div className="flex items-center justify-between text-sm text-muted pt-2 border-t border-border">
          <span>⏱ {Math.round(state.roundDurationSec / 60)} min / manche</span>
          <span>🏁 {state.totalRounds} manches</span>
        </div>
      </div>

      {isHost ? (
        <button className="btn btn-primary w-full text-lg py-3" onClick={start} disabled={busy || !canStart}>
          {canStart ? 'Lancer la partie 🏁' : 'En attente d\'un autre joueur…'}
        </button>
      ) : (
        <div className="panel p-4 text-center text-muted">En attente que l&apos;hôte lance la partie…</div>
      )}

      {error && <div className="panel p-3 border-accent text-accent">{error}</div>}
    </div>
  );
}
