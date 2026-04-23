'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { getSocket } from '@/lib/socket';
import { isSoundEnabled, setSoundEnabled, sfx } from '@/lib/sounds';

export default function HomePage() {
  const router = useRouter();
  const [name, setName] = useState('');
  const [code, setCode] = useState('');
  const [duration, setDuration] = useState(360);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [soundOn, setSoundOn] = useState(true);

  useEffect(() => {
    setSoundOn(isSoundEnabled());
  }, []);

  function toggleSound() {
    const next = !soundOn;
    setSoundEnabled(next);
    setSoundOn(next);
    if (next) sfx.click();
  }

  function create() {
    setError(null);
    if (!name.trim()) return setError('Entre un pseudo');
    setBusy(true);
    sfx.click();

    // Safety timeout: if server doesn't respond within 10s, unlock the button.
    const timeout = setTimeout(() => {
      setBusy(false);
      setError('Le serveur ne répond pas. Vérifie que `npm run dev` tourne bien dans le Terminal.');
      sfx.error();
    }, 10000);

    getSocket().emit('room:create', { name: name.trim(), roundDurationSec: duration }, res => {
      clearTimeout(timeout);
      setBusy(false);
      if (!res.ok) { setError(res.error); sfx.error(); return; }
      sessionStorage.setItem('car-hunt-name', name.trim());
      router.push(`/room/${res.data!.code}`);
    });
  }

  function join() {
    setError(null);
    if (!name.trim()) return setError('Entre un pseudo');
    if (!code.trim()) return setError('Entre un code de partie');
    setBusy(true);
    sfx.click();

    const timeout = setTimeout(() => {
      setBusy(false);
      setError('Le serveur ne répond pas. Vérifie que `npm run dev` tourne bien dans le Terminal.');
      sfx.error();
    }, 10000);

    getSocket().emit('room:join', { name: name.trim(), code: code.trim().toUpperCase() }, res => {
      clearTimeout(timeout);
      setBusy(false);
      if (!res.ok) { setError(res.error); sfx.error(); return; }
      sessionStorage.setItem('car-hunt-name', name.trim());
      router.push(`/room/${res.data!.code}`);
    });
  }

  return (
    <div className="space-y-8">
      <header className="text-center space-y-2 py-4 relative">
        <div className="absolute top-0 right-0 flex gap-2">
          <button
            className="btn btn-ghost text-xs"
            onClick={toggleSound}
            title={soundOn ? 'Couper le son' : 'Activer le son'}
          >
            {soundOn ? '🔊' : '🔇'}
          </button>
          <Link href="/history" className="btn btn-ghost text-xs">
            📊 Stats
          </Link>
        </div>
        <h1 className="text-5xl font-extrabold tracking-tight">
          🏁 <span className="text-accent">Car</span> Hunt
        </h1>
        <p className="text-muted">
          Trouve la meilleure annonce AutoScout24 selon le brief. 5 manches. 4 joueurs max. Gloire au malin.
        </p>
      </header>

      <div className="grid md:grid-cols-2 gap-4">
        <div className="panel p-6 space-y-4">
          <h2 className="text-xl font-bold">Créer une partie</h2>
          <input
            className="input"
            placeholder="Ton pseudo"
            value={name}
            onChange={e => setName(e.target.value)}
            maxLength={24}
          />
          <label className="block text-sm text-muted">
            Durée par manche : <span className="text-white">{Math.round(duration / 60)} min</span>
            <input
              type="range"
              className="w-full mt-2"
              min={300}
              max={600}
              step={30}
              value={duration}
              onChange={e => setDuration(Number(e.target.value))}
            />
          </label>
          <button className="btn btn-primary w-full" disabled={busy} onClick={create}>
            Créer une partie
          </button>
        </div>

        <div className="panel p-6 space-y-4">
          <h2 className="text-xl font-bold">Rejoindre</h2>
          <input
            className="input"
            placeholder="Ton pseudo"
            value={name}
            onChange={e => setName(e.target.value)}
            maxLength={24}
          />
          <input
            className="input uppercase tracking-widest text-center font-mono"
            placeholder="CODE"
            value={code}
            onChange={e => setCode(e.target.value.toUpperCase())}
            maxLength={8}
          />
          <button className="btn btn-ghost w-full" disabled={busy} onClick={join}>
            Rejoindre la partie
          </button>
        </div>
      </div>

      {error && <div className="panel p-4 border-accent text-accent anim-shake">{error}</div>}

      <footer className="text-center text-xs text-muted pt-8">
        Sites supportés : autoscout24.fr / .com / .de / .be. Timer 5–10 min. Bon chassage.
      </footer>
    </div>
  );
}
