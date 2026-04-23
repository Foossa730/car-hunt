'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { getHistory, computeStats, clearHistory, type GameRecord, type PlayerStats } from '@/lib/stats';

const CATEGORY_LABELS: Record<string, string> = {
  family: 'Familial',
  premium: 'Premium',
  sport: 'Sportive',
  utility: 'Utilitaire',
  daily: 'Daily',
  high_mileage: 'Gros rouleur',
  young_license: 'Jeune permis',
  keke: 'Kéké',
  mountain: 'Montagne',
  roadtrip: 'Roadtrip',
  business: 'Business',
  jackpot: 'Jackpot',
  showoff: 'Showoff',
};

export default function HistoryPage() {
  const [history, setHistory] = useState<GameRecord[]>([]);
  const [stats, setStats] = useState<PlayerStats | null>(null);
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
    const h = getHistory();
    setHistory(h);
    setStats(computeStats(h));
  }, []);

  function handleClear() {
    if (!window.confirm('Effacer tout l\'historique ? Cette action est irréversible.')) return;
    clearHistory();
    setHistory([]);
    setStats(computeStats([]));
  }

  if (!mounted) return null;

  return (
    <div className="space-y-6">
      <header className="flex items-center justify-between">
        <h1 className="text-3xl font-extrabold">📊 Mes stats</h1>
        <Link href="/" className="btn btn-ghost text-sm">← Accueil</Link>
      </header>

      {!stats || stats.gamesPlayed === 0 ? (
        <div className="panel p-10 text-center space-y-3">
          <div className="text-6xl">🎮</div>
          <div className="text-xl font-bold">Pas encore de parties jouées</div>
          <div className="text-muted">
            Tes statistiques apparaîtront ici une fois ta première partie terminée.
          </div>
          <Link href="/" className="btn btn-primary inline-flex mt-4">Jouer maintenant</Link>
        </div>
      ) : (
        <>
          {/* ===== Stats cards ===== */}
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
            <StatCard label="Parties jouées" value={stats.gamesPlayed} icon="🎮" />
            <StatCard
              label="Victoires"
              value={`${stats.gamesWon} (${stats.gamesPlayed > 0 ? Math.round((stats.gamesWon / stats.gamesPlayed) * 100) : 0}%)`}
              icon="🏆"
            />
            <StatCard label="Meilleur total" value={stats.bestFinalScore.toFixed(0)} icon="⭐" />
            <StatCard label="Hard kills subis" value={stats.hardKills} icon="⛔" />
            <StatCard label="Manches jouées" value={stats.totalRounds} icon="🏁" />
            <StatCard label="Moyenne / manche" value={stats.avgScorePerRound.toFixed(1)} icon="📈" />
            {stats.favoriteBrand && (
              <StatCard
                label="Marque favorite"
                value={`${stats.favoriteBrand.brand} (×${stats.favoriteBrand.count})`}
                icon="❤"
              />
            )}
            {stats.bestCategory && (
              <StatCard
                label="Spécialité"
                value={`${CATEGORY_LABELS[stats.bestCategory.category] ?? stats.bestCategory.category} (${stats.bestCategory.avgScore})`}
                icon="🎯"
              />
            )}
          </div>

          {/* ===== Game history ===== */}
          <div className="panel p-5 space-y-3">
            <h2 className="font-bold text-lg">Historique des parties</h2>
            <ul className="space-y-3">
              {history.map(g => (
                <GameRow key={g.id} game={g} />
              ))}
            </ul>
          </div>

          <button
            className="btn btn-ghost w-full text-sm text-accent hover:bg-accent/10"
            onClick={handleClear}
          >
            🗑 Effacer tout l&apos;historique
          </button>
        </>
      )}
    </div>
  );
}

function StatCard({ label, value, icon }: { label: string; value: string | number; icon: string }) {
  return (
    <div className="panel p-4 text-center">
      <div className="text-2xl mb-1">{icon}</div>
      <div className="text-xs uppercase tracking-widest text-muted">{label}</div>
      <div className="text-lg font-bold tabular-nums mt-1">{value}</div>
    </div>
  );
}

function GameRow({ game }: { game: GameRecord }) {
  const [expanded, setExpanded] = useState(false);
  const date = new Date(game.playedAt).toLocaleString('fr-FR', {
    day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit',
  });
  const medal = game.myPlace === 1 ? '🥇' : game.myPlace === 2 ? '🥈' : game.myPlace === 3 ? '🥉' : '🏁';

  return (
    <li className={`border rounded-lg overflow-hidden ${game.won ? 'border-accent2 bg-accent2/5' : 'border-border bg-panel2'}`}>
      <button
        className="w-full p-3 flex items-center gap-3 text-left hover:bg-panel/50 transition"
        onClick={() => setExpanded(e => !e)}
      >
        <span className="text-2xl">{medal}</span>
        <div className="flex-1 min-w-0">
          <div className="font-semibold text-sm">
            {game.myPlace}{ordinal(game.myPlace)} / {game.totalPlayers} — {game.myFinalScore.toFixed(0)} pts
          </div>
          <div className="text-xs text-muted">
            {date} • vs {game.opponents.map(o => o.name).join(', ')}
          </div>
        </div>
        <span className="text-muted text-xs">{expanded ? '▲' : '▼'}</span>
      </button>

      {expanded && (
        <div className="border-t border-border p-3 space-y-2 bg-panel/30">
          <div className="text-xs uppercase tracking-widest text-muted">Détail des 5 manches</div>
          {game.rounds.map((r, i) => (
            <div key={i} className="flex items-center gap-3 text-sm bg-panel2 rounded px-3 py-2">
              <span className="text-muted font-mono w-6">{i + 1}.</span>
              {r.myListingImage ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={`${process.env.NEXT_PUBLIC_SERVER_URL ?? 'http://localhost:4000'}/api/image?url=${encodeURIComponent(r.myListingImage)}`}
                  alt=""
                  className="w-12 h-12 object-cover rounded flex-shrink-0"
                  onError={e => { (e.currentTarget as HTMLImageElement).style.display = 'none'; }}
                />
              ) : (
                <span className="text-xl w-12 h-12 flex items-center justify-center bg-panel rounded flex-shrink-0">🚗</span>
              )}
              <div className="flex-1 min-w-0">
                <div className="truncate">
                  <span className="tag mr-1">{CATEGORY_LABELS[r.briefCategory] ?? r.briefCategory}</span>
                  <span className="text-muted italic text-xs">&laquo; {r.briefContext.slice(0, 50)}… &raquo;</span>
                </div>
                <div className="text-xs text-muted truncate">
                  {r.myListingTitle ?? 'Pas d\'annonce'}
                </div>
              </div>
              <div className="text-right">
                <div className="font-mono font-bold text-accent2">{r.myScore.toFixed(0)}</div>
                {r.hardKill && <div className="text-[10px] text-accent">⛔</div>}
              </div>
            </div>
          ))}
        </div>
      )}
    </li>
  );
}

function ordinal(n: number): string {
  if (n === 1) return 'er';
  return 'e';
}
