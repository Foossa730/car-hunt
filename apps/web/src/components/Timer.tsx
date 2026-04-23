'use client';

import { useEffect, useRef, useState } from 'react';
import { sfx } from '@/lib/sounds';

export function Timer({ endsAt }: { endsAt: number | null }) {
  const [now, setNow] = useState(() => Date.now());
  const lastTickRef = useRef<number | null>(null);

  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 250);
    return () => clearInterval(t);
  }, []);

  // Play tick sound on the last 5 seconds
  useEffect(() => {
    if (!endsAt) return;
    const remaining = Math.ceil((endsAt - now) / 1000);
    if (remaining <= 5 && remaining > 0 && lastTickRef.current !== remaining) {
      lastTickRef.current = remaining;
      sfx.tick();
    }
    if (remaining === 30 && lastTickRef.current !== 30) {
      lastTickRef.current = 30;
      sfx.timeWarning();
    }
  }, [now, endsAt]);

  if (!endsAt) return null;
  const remaining = Math.max(0, endsAt - now);
  const totalSec = Math.ceil(remaining / 1000);
  const mm = String(Math.floor(totalSec / 60)).padStart(2, '0');
  const ss = String(totalSec % 60).padStart(2, '0');
  const veryLow = totalSec <= 10;
  const low = totalSec <= 30;

  return (
    <div className={`panel px-4 py-3 text-center font-mono text-2xl tabular-nums transition ${
      veryLow ? 'text-accent anim-pulse-accent' : low ? 'text-accent2' : ''
    }`}>
      ⏱ {mm}:{ss}
    </div>
  );
}
