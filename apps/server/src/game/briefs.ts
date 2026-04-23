import { randomUUID } from 'node:crypto';
import type { Brief } from '@car-hunt/shared';
import { BRIEF_TEMPLATES } from './briefData.js';

function randInt(min: number, max: number): number {
  return Math.floor(Math.random() * (max - min + 1)) + min;
}

function roundTo(value: number, step: number): number {
  return Math.round(value / step) * step;
}

/**
 * Generate a brief, avoiding recently used templates (by category).
 */
export function generateBrief(recentCategories: string[] = []): Brief {
  // Filter out last-used categories if possible, else fall back to full pool.
  const available = BRIEF_TEMPLATES.filter(t => !recentCategories.includes(t.category));
  const pool = available.length > 0 ? available : BRIEF_TEMPLATES;
  const tpl = pool[randInt(0, pool.length - 1)]!;

  const context = tpl.lines[randInt(0, tpl.lines.length - 1)]!;

  const price = {
    mode: tpl.price.mode,
    value: roundTo(randInt(tpl.price.range[0], tpl.price.range[1]), 500),
  };
  const mileage = {
    mode: tpl.mileage.mode,
    value: roundTo(randInt(tpl.mileage.range[0], tpl.mileage.range[1]), 5000),
  };
  const year = {
    mode: tpl.year.mode,
    value: randInt(tpl.year.range[0], tpl.year.range[1]),
  };
  const power = {
    mode: tpl.power.mode,
    value: roundTo(randInt(tpl.power.range[0], tpl.power.range[1]), 5),
  };

  return {
    id: randomUUID(),
    category: tpl.category,
    context,
    price,
    mileage,
    year,
    power,
  };
}
