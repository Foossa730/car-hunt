'use client';

/**
 * Lightweight sound effects using the Web Audio API.
 * No external audio files needed — everything is generated in the browser.
 *
 * Usage: import { sfx } from '@/lib/sounds'; sfx.success();
 *
 * Respects a user preference stored in localStorage: car-hunt-sound-enabled
 */

type Wave = 'sine' | 'square' | 'triangle' | 'sawtooth';

let ctx: AudioContext | null = null;
function getCtx(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  if (!ctx) {
    try {
      // @ts-expect-error webkit fallback
      const Ctor = window.AudioContext || window.webkitAudioContext;
      if (!Ctor) return null;
      ctx = new Ctor();
    } catch {
      return null;
    }
  }
  // Resume if suspended (autoplay policies)
  if (ctx.state === 'suspended') ctx.resume().catch(() => {});
  return ctx;
}

export function isSoundEnabled(): boolean {
  if (typeof window === 'undefined') return false;
  return localStorage.getItem('car-hunt-sound-enabled') !== 'false';
}

export function setSoundEnabled(enabled: boolean): void {
  if (typeof window === 'undefined') return;
  localStorage.setItem('car-hunt-sound-enabled', enabled ? 'true' : 'false');
}

function beep(freq: number, duration: number, wave: Wave = 'sine', volume = 0.15, delay = 0): void {
  if (!isSoundEnabled()) return;
  const c = getCtx();
  if (!c) return;
  const now = c.currentTime + delay;
  const osc = c.createOscillator();
  const gain = c.createGain();
  osc.type = wave;
  osc.frequency.setValueAtTime(freq, now);
  gain.gain.setValueAtTime(0, now);
  gain.gain.linearRampToValueAtTime(volume, now + 0.005);
  gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
  osc.connect(gain).connect(c.destination);
  osc.start(now);
  osc.stop(now + duration + 0.05);
}

function sweep(from: number, to: number, duration: number, wave: Wave = 'sine', volume = 0.15): void {
  if (!isSoundEnabled()) return;
  const c = getCtx();
  if (!c) return;
  const now = c.currentTime;
  const osc = c.createOscillator();
  const gain = c.createGain();
  osc.type = wave;
  osc.frequency.setValueAtTime(from, now);
  osc.frequency.exponentialRampToValueAtTime(to, now + duration);
  gain.gain.setValueAtTime(0, now);
  gain.gain.linearRampToValueAtTime(volume, now + 0.01);
  gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
  osc.connect(gain).connect(c.destination);
  osc.start(now);
  osc.stop(now + duration + 0.05);
}

export const sfx = {
  /** Short positive chime when a listing is validated */
  success(): void {
    beep(660, 0.1, 'triangle', 0.15);
    beep(880, 0.15, 'triangle', 0.15, 0.08);
  },
  /** Dramatic descending tone for hard kills */
  hardKill(): void {
    sweep(440, 80, 0.5, 'sawtooth', 0.18);
  },
  /** Short tick, used for countdown last seconds */
  tick(): void {
    beep(1000, 0.05, 'square', 0.08);
  },
  /** Warning beep when timer is almost up */
  timeWarning(): void {
    beep(300, 0.12, 'square', 0.18);
    beep(300, 0.12, 'square', 0.18, 0.18);
  },
  /** Victory fanfare */
  podium(): void {
    const notes = [523, 659, 784, 1047]; // C E G C
    notes.forEach((f, i) => beep(f, 0.22, 'triangle', 0.18, i * 0.12));
  },
  /** Round starts */
  roundStart(): void {
    sweep(200, 600, 0.3, 'triangle', 0.15);
  },
  /** Click / selection */
  click(): void {
    beep(500, 0.05, 'sine', 0.08);
  },
  /** Error buzz */
  error(): void {
    beep(180, 0.2, 'sawtooth', 0.14);
  },
};
