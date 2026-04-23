import type { Brief, Criterion, Listing, ScoreBreakdown } from '@car-hunt/shared';
import { scoreCoherence } from './coherence.js';

/**
 * Scoring breakdown (total = 100):
 *   - Coherence     : 40 pts  (semantic match with brief context)
 *   - Criteria      : 20 pts  (5 pts × 4 absolute numeric criteria)
 *   - Comparison    : 40 pts  (8 pts × 5 categories, awarded among players)
 *
 * The comparison part requires ALL players' listings, so scoring happens in
 * two phases:
 *   1. scoreListingProvisional(listing, brief)     → coherence + criteria (60 pts)
 *   2. applyComparison(breakdowns, listings)       → fills comparison (40 pts)
 *      adds to total and returns final breakdowns
 */

// ============ criteria helpers ============

function scoreCriterion(
  label: string,
  value: number | null,
  criterion: Criterion,
  maxPoints: number,
  tolerance: number,
  notes: string[],
): number {
  if (value == null || !Number.isFinite(value)) {
    notes.push(`${label} introuvable → pénalité 50%`);
    return Math.round(maxPoints * 0.5 * 100) / 100;
  }
  const target = criterion.value;

  if (criterion.mode === 'max') {
    if (value <= target) return maxPoints;
    const over = value - target;
    const ratio = Math.max(0, 1 - over / (tolerance * 2));
    const pts = Math.round(maxPoints * ratio * 100) / 100;
    notes.push(`${label} hors limite (${value} > ${target}) → ${pts}/${maxPoints}`);
    return pts;
  }
  if (criterion.mode === 'min') {
    if (value >= target) return maxPoints;
    const under = target - value;
    const ratio = Math.max(0, 1 - under / (tolerance * 2));
    const pts = Math.round(maxPoints * ratio * 100) / 100;
    notes.push(`${label} sous le minimum (${value} < ${target}) → ${pts}/${maxPoints}`);
    return pts;
  }
  const delta = Math.abs(value - target);
  if (delta === 0) return maxPoints;
  const ratio = Math.max(0, 1 - delta / (tolerance * 2));
  const pts = Math.round(maxPoints * ratio * 100) / 100;
  if (pts < maxPoints) {
    notes.push(`${label} écart de ${delta} vs cible ${target} → ${pts}/${maxPoints}`);
  }
  return pts;
}

// ============ equipment scoring ============

/**
 * Estimates an equipment/trim score (0..100) for a listing.
 * Based on trim keywords in title/version, gallery size, gearbox,
 * extra features we can detect from text.
 */
export function equipmentScore(listing: Listing): number {
  let score = 30; // base
  const text = [listing.title, listing.version, listing.model]
    .filter(Boolean).join(' ').toLowerCase();

  // High-end trim keywords (many cars tag their top trims with these)
  const topTier = [
    'prestige', 'luxury', 'luxe', 'platinum', 'platine', 'exclusive', 'exécutive',
    'executive', 'signature', 'ultimate', 'vogue', 'autobiography', 'black edition',
    'first edition', 'limited', 'full', 'full option', 'haut de gamme',
  ];
  const midTier = [
    'sport', 'business', 'allure', 'intens', 'zen', 'life', 'style', 'elegance',
    'premium', 'design', 'gt line', 'gt-line', 's line', 's-line', 'm sport',
    'amg line', 'r-line', 'r line', 'n line', 'n-line', 'st line', 'st-line',
    'black', 'edition', 'techno', 'cosmo', 'advance', 'active', 'dynamic',
    'ambition', 'selection',
  ];
  const lowTier = [
    'access', 'essentiel', 'life', 'trend', 'basic', 'authentique', 'pure',
    'ambiance', 'confort',
  ];

  if (topTier.some(k => text.includes(k))) score += 35;
  else if (midTier.some(k => text.includes(k))) score += 18;
  else if (lowTier.some(k => text.includes(k))) score += 3;

  // Automatic gearbox = usually higher trim
  if (listing.gearbox === 'automatic') score += 10;

  // Gallery size = proxy for seller caring, often higher trim
  const imgs = listing.images?.length ?? 0;
  if (imgs >= 15) score += 15;
  else if (imgs >= 10) score += 10;
  else if (imgs >= 5) score += 5;

  // Extras hinted in title
  const features = [
    'cuir', 'leather', 'gps', 'navigation', 'nav ',
    'toit ouvrant', 'toit panoramique', 'sunroof', 'panoramic',
    'caméra', 'camera', '360', 'parking assist',
    'xenon', 'xénon', 'led', 'matrix',
    'sièges chauffants', 'heated seats', 'massage',
    'jantes', 'alu', 'alloy',
    'régulateur', 'cruise control', 'adaptive',
    'audio', 'harman', 'bose', 'b&o', 'meridian',
    'virtual cockpit', 'head-up', 'heads up',
  ];
  const hits = features.filter(f => text.includes(f)).length;
  score += Math.min(20, hits * 3);

  return Math.max(0, Math.min(100, score));
}

// ============ provisional score (phase 1) ============

const MAX_COHERENCE = 40;
const MAX_CRIT_EACH = 5; // 4 × 5 = 20
const MAX_COMP_EACH = 8; // 5 × 8 = 40

/**
 * Phase 1: coherence + absolute criteria = 60 points max.
 * Comparison (40) is added later via applyComparison().
 */
export function scoreListingProvisional(listing: Listing, brief: Brief): ScoreBreakdown {
  const notes: string[] = [];

  const priceTolerance = Math.max(2000, brief.price.value * 0.3);
  const mileageTolerance = Math.max(20000, brief.mileage.value * 0.3);
  const yearTolerance = 5;
  const powerTolerance = Math.max(50, brief.power.value * 0.4);

  const price = scoreCriterion('Prix', listing.price, brief.price, MAX_CRIT_EACH, priceTolerance, notes);
  const mileage = scoreCriterion('Kilométrage', listing.mileage, brief.mileage, MAX_CRIT_EACH, mileageTolerance, notes);
  const year = scoreCriterion('Année', listing.year, brief.year, MAX_CRIT_EACH, yearTolerance, notes);
  const power = scoreCriterion('Puissance', listing.power, brief.power, MAX_CRIT_EACH, powerTolerance, notes);

  const coh = scoreCoherence(listing, brief.category);
  // Scale coherence from 0..70 (internal) to 0..40 (our new max)
  const coherence = Math.round((coh.value / 70) * MAX_COHERENCE * 100) / 100;

  if (coh.hardKill) {
    notes.unshift(`⛔ Incohérent : ${coh.hardKill} — cohérence 0/${MAX_COHERENCE}`);
  }

  const criteria = Math.round((price + mileage + year + power) * 100) / 100;
  const provisionalTotal = Math.round((coherence + criteria) * 100) / 100;

  return {
    total: provisionalTotal,       // will be updated after comparison
    coherence,
    criteria,
    comparison: 0,
    price, mileage, year, power,
    compPrice: 0, compMileage: 0, compYear: 0, compPower: 0, compEquipment: 0,
    notes,
    coherencePros: coh.pros,
    coherenceCons: coh.cons,
    coherenceHardKill: coh.hardKill,
    comparisonNotes: [],
    provisional: true,
  };
}

// ============ comparison (phase 2) ============

/**
 * Phase 2: award 40 pts distributed across 5 comparison categories.
 * Points awarded per category (8 max each):
 *   - Cheapest price wins
 *   - Lowest mileage wins
 *   - Most recent year wins
 *   - Highest power wins
 *   - Best equipment wins
 *
 * Ranking policy: 1st gets full 8, 2nd gets 5, 3rd gets 3, 4th gets 1.
 * Ties share the points equally among tied players.
 * Players with null values get 0 for that category and a note.
 */
const PLACE_POINTS: Record<number, number> = { 1: 8, 2: 5, 3: 3, 4: 1 };

export interface PlayerEntry {
  playerId: string;
  listing: Listing;
  breakdown: ScoreBreakdown;
}

export function applyComparison(entries: PlayerEntry[]): PlayerEntry[] {
  if (entries.length === 0) return entries;

  // If only 1 player, they "win" each category they have data for — at 50% (no real competition).
  if (entries.length === 1) {
    const e = entries[0]!;
    const has = (v: number | null) => (v != null ? MAX_COMP_EACH / 2 : 0);
    e.breakdown.compPrice = has(e.listing.price);
    e.breakdown.compMileage = has(e.listing.mileage);
    e.breakdown.compYear = has(e.listing.year);
    e.breakdown.compPower = has(e.listing.power);
    e.breakdown.compEquipment = MAX_COMP_EACH / 2;
    e.breakdown.comparison =
      e.breakdown.compPrice + e.breakdown.compMileage + e.breakdown.compYear +
      e.breakdown.compPower + e.breakdown.compEquipment;
    e.breakdown.total = Math.round((e.breakdown.coherence + e.breakdown.criteria + e.breakdown.comparison) * 100) / 100;
    e.breakdown.provisional = false;
    e.breakdown.comparisonNotes = ['Un seul joueur → comparaison à 50%'];
    return entries;
  }

  // Compute equipment scores once
  const equip = new Map<string, number>();
  for (const e of entries) equip.set(e.playerId, equipmentScore(e.listing));

  // Score each category
  scoreCategory(entries, 'Prix', e => e.listing.price, 'lowest', bd => { bd.compPrice = 0; }, (bd, pts, note) => { bd.compPrice = pts; bd.comparisonNotes!.push(note); });
  scoreCategory(entries, 'Kilométrage', e => e.listing.mileage, 'lowest', bd => { bd.compMileage = 0; }, (bd, pts, note) => { bd.compMileage = pts; bd.comparisonNotes!.push(note); });
  scoreCategory(entries, 'Année', e => e.listing.year, 'highest', bd => { bd.compYear = 0; }, (bd, pts, note) => { bd.compYear = pts; bd.comparisonNotes!.push(note); });
  scoreCategory(entries, 'Puissance', e => e.listing.power, 'highest', bd => { bd.compPower = 0; }, (bd, pts, note) => { bd.compPower = pts; bd.comparisonNotes!.push(note); });
  scoreCategory(entries, 'Équipement', e => equip.get(e.playerId) ?? null, 'highest', bd => { bd.compEquipment = 0; }, (bd, pts, note) => { bd.compEquipment = pts; bd.comparisonNotes!.push(note); });

  // Finalize totals
  for (const e of entries) {
    const bd = e.breakdown;
    bd.comparison = Math.round((bd.compPrice + bd.compMileage + bd.compYear + bd.compPower + bd.compEquipment) * 100) / 100;
    bd.total = Math.round((bd.coherence + bd.criteria + bd.comparison) * 100) / 100;
    bd.provisional = false;
  }
  return entries;
}

function scoreCategory(
  entries: PlayerEntry[],
  label: string,
  getValue: (e: PlayerEntry) => number | null,
  direction: 'lowest' | 'highest',
  initEmpty: (bd: ScoreBreakdown) => void,
  setScore: (bd: ScoreBreakdown, pts: number, note: string) => void,
): void {
  // Init
  for (const e of entries) initEmpty(e.breakdown);

  // Split players with values vs null
  const withValue = entries.filter(e => getValue(e) != null);
  const withoutValue = entries.filter(e => getValue(e) == null);

  for (const e of withoutValue) {
    setScore(e.breakdown, 0, `${label} : donnée manquante → 0/${MAX_COMP_EACH}`);
  }

  if (withValue.length === 0) return;

  // Sort
  const sorted = [...withValue].sort((a, b) => {
    const va = getValue(a)!;
    const vb = getValue(b)!;
    return direction === 'lowest' ? va - vb : vb - va;
  });

  // Assign places with tie handling (tied players share the points of their tied places)
  let i = 0;
  let place = 1;
  while (i < sorted.length) {
    const currentValue = getValue(sorted[i]!)!;
    const tied: PlayerEntry[] = [];
    while (i < sorted.length && getValue(sorted[i]!) === currentValue) {
      tied.push(sorted[i]!);
      i++;
    }
    // Sum points for places [place..place+tied.length-1]
    let pool = 0;
    for (let p = place; p < place + tied.length; p++) {
      pool += PLACE_POINTS[p] ?? 0;
    }
    const share = Math.round((pool / tied.length) * 100) / 100;
    for (const t of tied) {
      const val = getValue(t)!;
      const medal = place === 1 ? '🥇' : place === 2 ? '🥈' : place === 3 ? '🥉' : '4e';
      const valStr = typeof val === 'number' ? val.toLocaleString('fr-FR') : String(val);
      setScore(
        t.breakdown,
        share,
        `${label} : ${medal} ${tied.length > 1 ? `(ex-æquo ${place}e)` : `${place}e`} avec ${valStr} → ${share}/${MAX_COMP_EACH}`,
      );
    }
    place += tied.length;
  }
}
