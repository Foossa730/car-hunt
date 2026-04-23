'use client';

import { useState } from 'react';
import type { Listing, ScoreBreakdown } from '@car-hunt/shared';
import { imageProxyUrl } from '@/lib/socket';

export function ListingCard({
  listing,
  score,
  playerName,
  highlight,
}: {
  listing: Listing;
  score: ScoreBreakdown;
  playerName: string;
  highlight?: boolean;
}) {
  const [imgIdx, setImgIdx] = useState(0);
  const gallery = (listing.images?.length ? listing.images : listing.imageUrl ? [listing.imageUrl] : []).slice(0, 10);
  const currentImg = gallery[imgIdx] ?? null;
  const proxied = imageProxyUrl(currentImg);

  const fmt = (v: number | null, unit = '') =>
    v == null ? '—' : `${v.toLocaleString('fr-FR')}${unit ? '\u00A0' + unit : ''}`;

  const fuelLabel: Record<Listing['fuel'], string> = {
    gasoline: 'Essence', diesel: 'Diesel', electric: 'Électrique',
    hybrid: 'Hybride', lpg: 'GPL', unknown: '—',
  };
  const gearboxLabel: Record<Listing['gearbox'], string> = {
    manual: 'Manuelle', automatic: 'Automatique', unknown: '—',
  };

  const fullTitle = listing.title ?? ([listing.brand, listing.model, listing.version].filter(Boolean).join(' ') || 'Sans titre');

  const cohPct = Math.round((score.coherence / 40) * 100);
  const cohColor =
    cohPct >= 75 ? 'text-green-400' :
    cohPct >= 50 ? 'text-yellow-400' :
    cohPct >= 25 ? 'text-orange-400' : 'text-accent';
  const cohBarColor =
    cohPct >= 75 ? 'bg-green-500' :
    cohPct >= 50 ? 'bg-yellow-500' :
    cohPct >= 25 ? 'bg-orange-500' : 'bg-accent';

  return (
    <div className={`panel overflow-hidden ${highlight ? 'ring-2 ring-accent2' : ''}`}>
      {/* ==== Gallery ==== */}
      {proxied ? (
        <div className="relative group">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={proxied}
            alt={fullTitle}
            className="w-full h-56 object-cover bg-panel2"
            onError={e => { (e.currentTarget as HTMLImageElement).style.display = 'none'; }}
          />
          {gallery.length > 1 && (
            <>
              <button
                className="absolute left-2 top-1/2 -translate-y-1/2 bg-black/60 hover:bg-black/80 text-white w-8 h-8 rounded-full"
                onClick={() => setImgIdx(i => (i - 1 + gallery.length) % gallery.length)}
                aria-label="Image précédente"
              >‹</button>
              <button
                className="absolute right-2 top-1/2 -translate-y-1/2 bg-black/60 hover:bg-black/80 text-white w-8 h-8 rounded-full"
                onClick={() => setImgIdx(i => (i + 1) % gallery.length)}
                aria-label="Image suivante"
              >›</button>
              <div className="absolute bottom-2 left-1/2 -translate-x-1/2 flex gap-1.5">
                {gallery.map((_, i) => (
                  <button
                    key={i}
                    className={`w-1.5 h-1.5 rounded-full ${i === imgIdx ? 'bg-white' : 'bg-white/40'}`}
                    onClick={() => setImgIdx(i)}
                    aria-label={`Image ${i + 1}`}
                  />
                ))}
              </div>
              <div className="absolute top-2 right-2 bg-black/60 text-white text-xs px-2 py-0.5 rounded">
                {imgIdx + 1}/{gallery.length}
              </div>
            </>
          )}
        </div>
      ) : (
        <div className="w-full h-56 bg-panel2 flex items-center justify-center text-muted">
          🚗 Pas d&apos;image
        </div>
      )}

      <div className="p-4 space-y-4">
        {/* ==== Title + score ==== */}
        <div className="flex justify-between items-start gap-3">
          <div className="flex-1 min-w-0">
            <h3 className="font-bold leading-tight">{fullTitle}</h3>
            {(listing.brand || listing.model) && (
              <div className="text-xs text-muted mt-0.5">
                {[listing.brand, listing.model, listing.version].filter(Boolean).join(' • ')}
              </div>
            )}
          </div>
          <div className="text-right">
            <div className="text-3xl font-extrabold text-accent2 tabular-nums leading-none">{score.total}</div>
            <div className="text-[10px] text-muted uppercase tracking-widest">
              {score.provisional ? 'provisoire' : '/ 100'}
            </div>
          </div>
        </div>

        {/* ==== Meta tags ==== */}
        <div className="flex flex-wrap gap-1.5">
          <span className="tag">👤 {playerName}</span>
          {listing.manual && <span className="tag">saisie manuelle</span>}
          {listing.sellerType !== 'unknown' && (
            <span className="tag">{listing.sellerType === 'dealer' ? '🏢 Pro' : '👤 Particulier'}</span>
          )}
          {listing.location && <span className="tag">📍 {listing.location}</span>}
        </div>

        {/* ==== Coherence (40 pts) ==== */}
        <div className="bg-panel2/80 border border-border rounded-lg p-3 space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-xs uppercase tracking-widest text-muted">🎯 Cohérence brief</span>
            <span className={`font-mono text-lg font-bold tabular-nums ${cohColor}`}>
              {score.coherence}<span className="text-muted text-xs">/40</span>
            </span>
          </div>
          <div className="h-2 bg-panel rounded-full overflow-hidden">
            <div className={`h-full ${cohBarColor} transition-all`} style={{ width: `${cohPct}%` }} />
          </div>
          {score.coherenceHardKill && (
            <div className="text-accent text-xs font-semibold pt-1">
              ⛔ {score.coherenceHardKill}
            </div>
          )}
          {(score.coherencePros?.length || score.coherenceCons?.length) ? (
            <details className="text-xs">
              <summary className="cursor-pointer text-muted hover:text-white">Pourquoi ce score ?</summary>
              <div className="mt-2 space-y-1">
                {score.coherencePros?.map((p, i) => (
                  <div key={`p-${i}`} className="text-green-400">✓ {p}</div>
                ))}
                {score.coherenceCons?.map((c, i) => (
                  <div key={`c-${i}`} className="text-accent">✗ {c}</div>
                ))}
              </div>
            </details>
          ) : null}
        </div>

        {/* ==== Criteria (20 pts) ==== */}
        <div className="bg-panel2/80 border border-border rounded-lg p-3 space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-xs uppercase tracking-widest text-muted">📊 Critères chiffrés</span>
            <span className="font-mono text-lg font-bold tabular-nums text-accent2">
              {score.criteria}<span className="text-muted text-xs">/20</span>
            </span>
          </div>
          <div className="grid grid-cols-2 gap-2 text-sm">
            <ScoredRow label="Prix" value={fmt(listing.price, '€')} points={score.price} max={5} />
            <ScoredRow label="Km" value={fmt(listing.mileage, 'km')} points={score.mileage} max={5} />
            <ScoredRow label="Année" value={fmt(listing.year)} points={score.year} max={5} />
            <ScoredRow label="Puissance" value={fmt(listing.power, 'ch')} points={score.power} max={5} />
          </div>
        </div>

        {/* ==== Comparison (40 pts) ==== */}
        {score.provisional ? (
          <div className="bg-panel2/50 border border-dashed border-border rounded-lg p-3 text-xs text-muted italic">
            ⚔ Comparaison entre joueurs : calculée en fin de manche (40 pts en jeu)
          </div>
        ) : (
          <div className="bg-panel2/80 border border-border rounded-lg p-3 space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs uppercase tracking-widest text-muted">⚔ Comparaison joueurs</span>
              <span className="font-mono text-lg font-bold tabular-nums text-accent2">
                {score.comparison}<span className="text-muted text-xs">/40</span>
              </span>
            </div>
            <div className="grid grid-cols-1 gap-1 text-xs">
              <CompRow label="💰 Moins cher" points={score.compPrice} />
              <CompRow label="🛣 Moins de km" points={score.compMileage} />
              <CompRow label="📅 Plus récent" points={score.compYear} />
              <CompRow label="🐎 Plus puissant" points={score.compPower} />
              <CompRow label="✨ Mieux équipé" points={score.compEquipment} />
            </div>
            {score.comparisonNotes && score.comparisonNotes.length > 0 && (
              <details className="text-xs">
                <summary className="cursor-pointer text-muted hover:text-white">Détail</summary>
                <ul className="mt-2 space-y-0.5 text-muted">
                  {score.comparisonNotes.map((n, i) => <li key={i}>{n}</li>)}
                </ul>
              </details>
            )}
          </div>
        )}

        {/* ==== Full specs ==== */}
        <details className="text-sm">
          <summary className="cursor-pointer text-muted hover:text-white text-xs uppercase tracking-widest">
            Caractéristiques complètes
          </summary>
          <div className="mt-3 grid grid-cols-2 gap-x-4 gap-y-1.5 text-xs">
            <Spec label="Carburant" value={fuelLabel[listing.fuel]} />
            <Spec label="Boîte" value={gearboxLabel[listing.gearbox]} />
            <Spec label="Cylindrée" value={listing.displacement ? `${listing.displacement} cm³` : '—'} />
            <Spec label="Couleur" value={listing.color ?? '—'} />
            <Spec label="Portes" value={fmt(listing.doors)} />
            <Spec label="Places" value={fmt(listing.seats)} />
            <Spec label="Propriétaires" value={fmt(listing.owners)} />
            <Spec label="CO₂" value={listing.co2 != null ? `${listing.co2} g/km` : '—'} />
            <Spec label="Conso" value={listing.consumption != null ? `${listing.consumption} l/100 km` : '—'} />
          </div>
        </details>

        {/* ==== Source link ==== */}
        {listing.sourceUrl && (
          <a
            href={listing.sourceUrl}
            target="_blank"
            rel="noreferrer noopener"
            className="text-xs text-accent2 hover:underline block truncate border-t border-border pt-3"
          >
            Voir l&apos;annonce d&apos;origine ↗
          </a>
        )}
      </div>
    </div>
  );
}

function ScoredRow({ label, value, points, max }: { label: string; value: string; points: number; max: number }) {
  return (
    <div className="flex justify-between items-center bg-panel2/60 rounded px-2 py-1.5">
      <span className="text-muted text-xs">{label}</span>
      <span className="tabular-nums">
        <span className="text-white">{value}</span>
        <span className="text-accent2 ml-2 font-mono text-xs">{points}/{max}</span>
      </span>
    </div>
  );
}

function CompRow({ label, points }: { label: string; points: number }) {
  const pct = (points / 8) * 100;
  const color = pct >= 75 ? 'bg-green-500' : pct >= 50 ? 'bg-yellow-500' : pct >= 25 ? 'bg-orange-500' : 'bg-accent/70';
  return (
    <div className="flex items-center gap-2">
      <span className="text-white w-36 flex-shrink-0">{label}</span>
      <div className="flex-1 h-1.5 bg-panel rounded-full overflow-hidden">
        <div className={`h-full ${color}`} style={{ width: `${Math.max(5, pct)}%` }} />
      </div>
      <span className="font-mono text-accent2 tabular-nums w-12 text-right">{points}/8</span>
    </div>
  );
}

function Spec({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex justify-between border-b border-border/50 py-1">
      <span className="text-muted">{label}</span>
      <span className="text-white font-medium">{value}</span>
    </div>
  );
}
