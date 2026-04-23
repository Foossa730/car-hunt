import type { CheerioAPI } from 'cheerio';
import type { Listing } from '@car-hunt/shared';

export interface AdapterInput {
  url: URL;
  html: string;      // full HTML after JS render
  $: CheerioAPI;     // preloaded for convenience
}

export interface SiteAdapter {
  domain: string;
  matches(url: URL): boolean;
  extract(input: AdapterInput): Partial<Listing>;
}

// ===== Parsing helpers =====

/** Parse "24 500 km" / "24,500 km" / "24.500km" → 24500 */
export function parseNumber(raw: string | null | undefined): number | null {
  if (!raw) return null;
  const cleaned = raw.replace(/[^\d.,]/g, '');
  if (!cleaned) return null;
  // Remove thousand separators (spaces/dots), keep last comma/dot as decimal if needed.
  // For our fields (price, km, year, power) we always want integers.
  const digits = cleaned.replace(/[.,\s]/g, '');
  const n = Number.parseInt(digits, 10);
  return Number.isFinite(n) ? n : null;
}

/** Extract first 4-digit year between 1990-2030 */
export function parseYear(raw: string | null | undefined): number | null {
  if (!raw) return null;
  const m = raw.match(/\b(19[9]\d|20[0-3]\d)\b/);
  return m ? Number.parseInt(m[1]!, 10) : null;
}

/**
 * Pick the most plausible vehicle year from free-form text.
 * Collects ALL 4-digit years in 1990..(currentYear+1), keeps the mode (most frequent).
 * On ties, prefers the MOST RECENT year — cars are rarely older than ~35 years on AS24,
 * and the tie-breaker avoids picking footer copyright years like 2000.
 */
export function parseYearSmart(text: string): number | null {
  if (!text) return null;
  const thisYear = new Date().getFullYear();
  const candidates: number[] = [];
  const re = /\b(19[9]\d|20[0-3]\d)\b/g;
  let match: RegExpExecArray | null;
  while ((match = re.exec(text)) !== null) {
    const y = Number.parseInt(match[1]!, 10);
    if (y >= 1990 && y <= thisYear + 1) candidates.push(y);
  }
  if (candidates.length === 0) return null;

  // Count occurrences
  const counts = new Map<number, number>();
  for (const y of candidates) counts.set(y, (counts.get(y) ?? 0) + 1);
  let bestYear: number | null = null;
  let bestCount = -1;
  for (const [y, c] of counts) {
    if (c > bestCount || (c === bestCount && bestYear != null && y > bestYear)) {
      bestYear = y;
      bestCount = c;
    }
  }
  return bestYear;
}

/** Convert kW → ch if needed, pick higher plausible value */
export function normalizePower(hpLike: number | null, kwLike: number | null): number | null {
  if (hpLike && hpLike > 30 && hpLike < 2000) return hpLike;
  if (kwLike && kwLike > 20 && kwLike < 1500) return Math.round(kwLike * 1.36);
  return null;
}

export function detectFuel(text: string): Listing['fuel'] {
  const t = text.toLowerCase();
  if (/\b(electri|electr|éléctr|elettr)/.test(t)) return 'electric';
  if (/\b(hybrid|ibrida)/.test(t)) return 'hybrid';
  if (/\b(diesel|gasó|gasoil)/.test(t)) return 'diesel';
  if (/\b(lpg|gpl)/.test(t)) return 'lpg';
  if (/\b(gasoline|essence|benzina|petrol|benzin)/.test(t)) return 'gasoline';
  return 'unknown';
}

export function detectGearbox(text: string): Listing['gearbox'] {
  const t = text.toLowerCase();
  if (/\b(automat|boîte auto|bva|dsg|tiptronic|s-tronic)/.test(t)) return 'automatic';
  if (/\b(manual|manuelle|bvm|schalt)/.test(t)) return 'manual';
  return 'unknown';
}
