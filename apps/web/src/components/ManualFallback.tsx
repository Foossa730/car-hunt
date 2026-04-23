'use client';

import { useState } from 'react';
import { getSocket } from '@/lib/socket';

export function ManualFallback({ initialUrl, onDone }: { initialUrl: string; onDone: () => void }) {
  const [price, setPrice] = useState('');
  const [year, setYear] = useState('');
  const [mileage, setMileage] = useState('');
  const [power, setPower] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  function submit() {
    setError(null);
    const p = Number(price), y = Number(year), m = Number(mileage), pw = Number(power);
    if ([p, y, m, pw].some(x => !Number.isFinite(x) || x < 0)) {
      return setError('Remplis tous les champs avec des nombres valides');
    }
    setBusy(true);
    getSocket().emit(
      'round:submit_manual',
      { sourceUrl: initialUrl, price: Math.round(p), year: Math.round(y), mileage: Math.round(m), power: Math.round(pw) },
      res => {
        setBusy(false);
        if (!res.ok) setError(res.error);
        else onDone();
      },
    );
  }

  return (
    <div className="panel p-4 space-y-3 border-accent2">
      <div className="text-sm text-muted">
        Extraction auto impossible. Saisis les 4 valeurs à la main pour valider ta soumission :
      </div>
      <div className="grid grid-cols-2 gap-2">
        <label className="text-xs text-muted">
          Prix (€)
          <input className="input mt-1" inputMode="numeric" value={price} onChange={e => setPrice(e.target.value)} placeholder="18000" />
        </label>
        <label className="text-xs text-muted">
          Année
          <input className="input mt-1" inputMode="numeric" value={year} onChange={e => setYear(e.target.value)} placeholder="2019" />
        </label>
        <label className="text-xs text-muted">
          Kilométrage
          <input className="input mt-1" inputMode="numeric" value={mileage} onChange={e => setMileage(e.target.value)} placeholder="80000" />
        </label>
        <label className="text-xs text-muted">
          Puissance (ch)
          <input className="input mt-1" inputMode="numeric" value={power} onChange={e => setPower(e.target.value)} placeholder="130" />
        </label>
      </div>
      {error && <div className="text-accent text-sm">{error}</div>}
      <button className="btn btn-primary w-full" onClick={submit} disabled={busy}>
        Valider la saisie manuelle
      </button>
    </div>
  );
}
