'use client';

import { useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import type { RoomState } from '@car-hunt/shared';
import { getSocket } from '@/lib/socket';
import { sfx } from '@/lib/sounds';
import { buildGameRecord, saveGame } from '@/lib/stats';

const MEDAL = ['🥇', '🥈', '🥉'];

export function Podium({ state, mySocketId }: { state: RoomState; mySocketId: string | null }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const savedRef = useRef(false);

  const players = Object.fromEntries(state.players.map(p => [p.id, p]));
  const ranking = [...state.players].sort((a, b) => b.totalScore - a.totalScore);
  const winner = ranking[0];
  const isMe = !!winner && winner.id === mySocketId;
  const myName = mySocketId ? players[mySocketId]?.name : null;

  // Podium sound + save game on mount (once per game)
  useEffect(() => {
    if (savedRef.current) return;
    savedRef.current = true;
    sfx.podium();

    // Save to history (only once, only if we have a valid player id)
    if (mySocketId && myName && state.history.length > 0) {
      const record = buildGameRecord({
        myPlayerId: mySocketId,
        myName,
        players: state.players.map(p => ({ id: p.id, name: p.name, totalScore: p.totalScore })),
        history: state.history,
      });
      saveGame(record);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function rematch() {
    setError(null);
    setBusy(true);
    sfx.click();
    getSocket().emit('room:rematch', res => {
      setBusy(false);
      if (!res.ok) setError(res.error);
    });
  }

  function backHome() {
    sfx.click();
    router.push('/');
  }

  return (
    <div className="space-y-6 relative">
      {/* Winner banner */}
      <div className="panel p-8 text-center space-y-4 bg-gradient-to-br from-panel to-panel2 anim-pop-in relative overflow-hidden">
        {isMe && <ConfettiRain />}
        <h2 className="text-3xl font-extrabold">🏁 Fin de partie</h2>
        {winner && (
          <p className="text-2xl">
            {isMe ? 'Bien joué, ' : 'Victoire de '}
            <span className="text-accent2 font-extrabold anim-glow-gold inline-block">{winner.name}</span>
            {' avec '}
            <span className="font-mono font-bold">{winner.totalScore.toFixed(1)}</span>
            {' pts'}
          </p>
        )}
      </div>

      {/* Final ranking */}
      <div className="panel p-5 space-y-3 anim-slide-up">
        <h3 className="font-bold text-lg">Classement final</h3>
        <ol className="space-y-2">
          {ranking.map((p, i) => (
            <li
              key={p.id}
              className={`flex justify-between items-center rounded-lg px-4 py-3 border transition ${
                i === 0 ? 'bg-accent2/10 border-accent2' : 'bg-panel2 border-border'
              }`}
              style={{ animationDelay: `${i * 100}ms` }}
            >
              <span className="flex items-center gap-3">
                <span className="w-8 text-2xl">{MEDAL[i] ?? '🏁'}</span>
                <span className="font-bold text-lg">{p.name}</span>
                {p.id === mySocketId && <span className="tag">toi</span>}
              </span>
              <span className="font-mono text-2xl tabular-nums text-accent2">{p.totalScore.toFixed(1)}</span>
            </li>
          ))}
        </ol>
      </div>

      {/* Round recap */}
      <div className="panel p-5 space-y-3 anim-slide-up">
        <h3 className="font-bold">Récap des manches</h3>
        <ul className="space-y-2 text-sm">
          {state.history.map(r => {
            const top = r.ranking[0];
            const topPlayer = top ? players[top.playerId] : null;
            return (
              <li key={r.roundNumber} className="flex justify-between bg-panel2 rounded px-3 py-2 border border-border">
                <span>
                  <span className="text-muted">Manche {r.roundNumber} —</span>{' '}
                  <span className="italic text-muted">&laquo; {r.brief.context.slice(0, 60)}{r.brief.context.length > 60 ? '…' : ''} &raquo;</span>
                </span>
                <span className="whitespace-nowrap ml-2">
                  {topPlayer?.name} <span className="text-accent2 font-mono">{top?.score.toFixed(1)}</span>
                </span>
              </li>
            );
          })}
        </ul>
      </div>

      {/* Actions */}
      <div className="space-y-2">
        {mySocketId === state.hostId && (
          <button
            className="btn btn-primary w-full text-lg py-3"
            onClick={rematch}
            disabled={busy}
          >
            🔄 Rejouer avec les mêmes joueurs
          </button>
        )}
        <button className="btn btn-ghost w-full" onClick={backHome}>
          Retour à l&apos;accueil
        </button>
      </div>
      {mySocketId !== state.hostId && (
        <div className="text-center text-muted text-sm">
          L&apos;hôte peut relancer une partie en un clic
        </div>
      )}
      {error && <div className="panel p-3 border-accent text-accent">{error}</div>}
    </div>
  );
}

function ConfettiRain() {
  const pieces = Array.from({ length: 30 }, (_, i) => i);
  const colors = ['#ff4d4d', '#ffb454', '#4ade80', '#60a5fa', '#f472b6', '#fbbf24'];
  return (
    <div className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden>
      {pieces.map(i => {
        const left = Math.random() * 100;
        const delay = Math.random() * 2;
        const color = colors[Math.floor(Math.random() * colors.length)];
        const size = 6 + Math.random() * 8;
        return (
          <span
            key={i}
            className="absolute top-0 anim-confetti"
            style={{
              left: `${left}%`,
              width: `${size}px`,
              height: `${size * 0.5}px`,
              background: color,
              animationDelay: `${delay}s`,
              borderRadius: '2px',
            }}
          />
        );
      })}
    </div>
  );
}
