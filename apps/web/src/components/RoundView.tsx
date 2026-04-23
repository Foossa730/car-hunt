'use client';

import { useEffect, useRef, useState } from 'react';
import type { RoomState, SubmissionStatus, Listing } from '@car-hunt/shared';
import { getSocket, imageProxyUrl } from '@/lib/socket';
import { sfx } from '@/lib/sounds';
import { BriefCard } from './BriefCard';
import { Timer } from './Timer';
import { ManualFallback } from './ManualFallback';

export function RoundView({ state, mySocketId }: { state: RoomState; mySocketId: string | null }) {
  const [url, setUrl] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [showHardKill, setShowHardKill] = useState(false);
  const myStatus: SubmissionStatus | undefined = mySocketId ? state.submissions[mySocketId] : undefined;
  const canSubmit = myStatus?.state === 'idle' || myStatus?.state === 'error';

  // Play round start sound when component mounts fresh
  const startedRef = useRef(false);
  useEffect(() => {
    if (!startedRef.current) {
      startedRef.current = true;
      sfx.roundStart();
    }
  }, []);

  // Play success / hard-kill sound when my submission transitions to 'done'
  const lastStateRef = useRef<SubmissionStatus['state'] | null>(null);
  useEffect(() => {
    if (!myStatus) return;
    if (myStatus.state === 'done' && lastStateRef.current !== 'done') {
      if (myStatus.score.coherenceHardKill) {
        sfx.hardKill();
        setShowHardKill(true);
        setTimeout(() => setShowHardKill(false), 2500);
      } else {
        sfx.success();
      }
    } else if (myStatus.state === 'error' && lastStateRef.current !== 'error') {
      sfx.error();
    }
    lastStateRef.current = myStatus.state;
  }, [myStatus]);

  function submit() {
    setError(null);
    if (!url.trim().startsWith('http')) return setError('Colle une URL AutoScout24');
    setBusy(true);
    sfx.click();
    getSocket().emit('round:submit_url', { url: url.trim() }, res => {
      setBusy(false);
      if (!res.ok) {
        setError(res.error);
        sfx.error();
      }
    });
  }

  // Anti-boredom stats while waiting for others
  const submittedCount = Object.values(state.submissions).filter(s => s.state === 'done' || s.state === 'error').length;
  const totalPlayers = state.players.length;
  const everyoneDone = submittedCount === totalPlayers;

  return (
    <div className="space-y-6 relative">
      {showHardKill && <HardKillStamp />}

      <div className="flex justify-between items-start gap-4">
        <div className="flex-1">
          {state.brief && (
            <BriefCard brief={state.brief} currentRound={state.currentRound} totalRounds={state.totalRounds} />
          )}
        </div>
        <Timer endsAt={state.roundEndsAt} />
      </div>

      <div className="panel p-5 space-y-3">
        <h3 className="font-bold">Ta soumission</h3>

        {canSubmit && (
          <>
            <div className="flex gap-2">
              <input
                className="input flex-1"
                placeholder="Colle ici une URL AutoScout24 (autoscout24.fr/offres/…)"
                value={url}
                onChange={e => setUrl(e.target.value)}
                onKeyDown={e => { if (e.key === 'Enter' && !busy) submit(); }}
              />
              <button className="btn btn-primary" onClick={submit} disabled={busy}>
                {busy ? '...' : 'Envoyer'}
              </button>
            </div>
            {error && <div className="text-accent text-sm anim-shake">{error}</div>}
          </>
        )}

        {myStatus?.state === 'extracting' && (
          <div className="flex items-center gap-3 text-sm text-muted">
            <span className="inline-block h-2 w-2 rounded-full bg-accent2 anim-pulse-accent" />
            ⏳ Analyse de l&apos;annonce en cours…
          </div>
        )}
        {myStatus?.state === 'error' && (
          <div className="space-y-3">
            <div className="text-accent text-sm">⚠ {myStatus.message}</div>
            {myStatus.needsManual && (
              <ManualFallback initialUrl={myStatus.url} onDone={() => setError(null)} />
            )}
          </div>
        )}
        {myStatus?.state === 'done' && (
          <div className="space-y-3 anim-pop-in">
            <div className="text-green-400 text-sm">
              ✓ Annonce validée. Score provisoire : <span className="font-bold">{myStatus.score.total}/100</span>.
            </div>
            <MySubmissionPreview listing={myStatus.listing} />
            {!everyoneDone && <WaitingForOthers state={state} />}
          </div>
        )}
      </div>

      <div className="panel p-5 space-y-3">
        <h3 className="font-bold">État des joueurs</h3>
        <ul className="grid sm:grid-cols-2 gap-2">
          {state.players.map(p => {
            const s = state.submissions[p.id];
            return (
              <li key={p.id} className="flex items-center gap-3 bg-panel2 rounded-lg px-3 py-2 border border-border">
                <span className="font-semibold">{p.name}</span>
                <span className="ml-auto text-xs">{statusLabel(s)}</span>
              </li>
            );
          })}
        </ul>
      </div>
    </div>
  );
}

function statusLabel(s: SubmissionStatus | undefined): JSX.Element {
  if (!s || s.state === 'idle') return <span className="text-muted">en attente…</span>;
  if (s.state === 'submitting') return <span className="text-accent2">envoi…</span>;
  if (s.state === 'extracting') return <span className="text-accent2 anim-pulse-accent inline-block">analyse…</span>;
  if (s.state === 'error') return <span className="text-accent">erreur</span>;
  return <span className="text-green-400 font-semibold">✓ {s.score.total}</span>;
}

function MySubmissionPreview({ listing }: { listing: Listing }) {
  const img = imageProxyUrl(listing.imageUrl ?? listing.images?.[0] ?? null);
  const title = listing.title ?? ([listing.brand, listing.model, listing.version].filter(Boolean).join(' ') || 'Ton annonce');
  const fmt = (v: number | null, u = '') => v == null ? '—' : `${v.toLocaleString('fr-FR')}${u ? ' ' + u : ''}`;

  return (
    <div className="flex gap-3 bg-panel2 rounded-lg p-3 border border-border anim-slide-up">
      {img ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={img}
          alt={title}
          className="w-32 h-32 object-cover rounded flex-shrink-0 bg-panel"
          onError={e => { (e.currentTarget as HTMLImageElement).style.display = 'none'; }}
        />
      ) : (
        <div className="w-32 h-32 bg-panel rounded flex items-center justify-center text-3xl flex-shrink-0">🚗</div>
      )}
      <div className="flex-1 min-w-0 text-sm">
        <div className="font-semibold truncate">{title}</div>
        {(listing.brand || listing.location) && (
          <div className="text-xs text-muted truncate">
            {[listing.brand, listing.location].filter(Boolean).join(' • ')}
          </div>
        )}
        <div className="grid grid-cols-2 gap-x-3 gap-y-0.5 text-xs text-muted mt-2">
          <span>💰 <span className="text-white">{fmt(listing.price, '€')}</span></span>
          <span>🛣 <span className="text-white">{fmt(listing.mileage, 'km')}</span></span>
          <span>📅 <span className="text-white">{fmt(listing.year)}</span></span>
          <span>🐎 <span className="text-white">{fmt(listing.power, 'ch')}</span></span>
        </div>
      </div>
    </div>
  );
}

/**
 * Displayed after my submission is done, while waiting for others.
 * Shows fun live stats of the current round.
 */
function WaitingForOthers({ state }: { state: RoomState }) {
  const submitted = state.players.filter(p => {
    const s = state.submissions[p.id];
    return s && (s.state === 'done' || s.state === 'error');
  });
  const pending = state.players.filter(p => {
    const s = state.submissions[p.id];
    return !s || s.state === 'idle' || s.state === 'extracting' || s.state === 'submitting';
  });

  // Live mini-stats: cheapest / most powerful among already-submitted
  const doneListings = submitted
    .map(p => ({ name: p.name, s: state.submissions[p.id] }))
    .filter(x => x.s && x.s.state === 'done') as { name: string; s: Extract<SubmissionStatus, { state: 'done' }> }[];

  const cheapest = [...doneListings]
    .filter(x => x.s.listing.price != null)
    .sort((a, b) => (a.s.listing.price! - b.s.listing.price!))[0];
  const mostPowerful = [...doneListings]
    .filter(x => x.s.listing.power != null)
    .sort((a, b) => (b.s.listing.power! - a.s.listing.power!))[0];
  const highestScore = [...doneListings]
    .sort((a, b) => b.s.score.total - a.s.score.total)[0];

  return (
    <div className="bg-panel2/60 border border-border border-dashed rounded-lg p-3 space-y-2 text-sm">
      <div className="flex items-center gap-2">
        <span className="inline-block h-2 w-2 rounded-full bg-accent2 anim-pulse-accent" />
        <span className="font-semibold">En attente des autres joueurs…</span>
      </div>
      {pending.length > 0 && (
        <div className="text-xs text-muted">
          Encore {pending.map(p => p.name).join(', ')} à jouer
        </div>
      )}
      {doneListings.length >= 1 && (
        <div className="pt-2 border-t border-border/50 space-y-1 text-xs text-muted">
          <div className="uppercase tracking-widest text-[10px]">Classement provisoire</div>
          {cheapest && (
            <div>💰 Le moins cher : <span className="text-white">{cheapest.name}</span> ({cheapest.s.listing.price!.toLocaleString('fr-FR')} €)</div>
          )}
          {mostPowerful && (
            <div>🐎 Le plus puissant : <span className="text-white">{mostPowerful.name}</span> ({mostPowerful.s.listing.power} ch)</div>
          )}
          {highestScore && (
            <div>🏆 Meilleur score provisoire : <span className="text-white">{highestScore.name}</span> ({highestScore.s.score.total}/100)</div>
          )}
        </div>
      )}
    </div>
  );
}

function HardKillStamp() {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center pointer-events-none">
      <div className="anim-stamp border-8 border-accent text-accent font-extrabold text-6xl px-8 py-4 bg-bg/90 rounded-lg shadow-2xl">
        ⛔ HARD KILL
      </div>
    </div>
  );
}
