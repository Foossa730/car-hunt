import { describe, it, expect } from 'vitest';
import { scoreListingProvisional, applyComparison, equipmentScore, type PlayerEntry } from '../src/game/scoring.js';
import type { Brief, Listing } from '@car-hunt/shared';

function makeBrief(partial: Partial<Brief> = {}): Brief {
  return {
    id: 'test',
    category: 'family',
    context: 'test',
    price: { mode: 'max', value: 20000 },
    mileage: { mode: 'max', value: 100000 },
    year: { mode: 'min', value: 2018 },
    power: { mode: 'min', value: 120 },
    ...partial,
  };
}

function makeListing(partial: Partial<Listing> = {}): Listing {
  return {
    sourceUrl: 'http://test/x', domain: 'test',
    title: 'Generic car',
    price: 18000, mileage: 80000, year: 2019, power: 130,
    fuel: 'diesel', gearbox: 'manual',
    brand: null, model: null, version: null, color: null,
    displacement: null, doors: null, seats: 5,
    owners: null, co2: null, consumption: null,
    location: null, sellerType: 'unknown',
    imageUrl: null, images: [],
    manual: false, extractionMethod: 'jsonld',
    ...partial,
  };
}

function makeEntry(id: string, listing: Listing, brief: Brief): PlayerEntry {
  return { playerId: id, listing, breakdown: scoreListingProvisional(listing, brief) };
}

describe('provisional scoring (phase 1)', () => {
  it('returns a total of coherence + criteria only', () => {
    const s = scoreListingProvisional(makeListing(), makeBrief());
    expect(s.provisional).toBe(true);
    expect(s.comparison).toBe(0);
    // Coherence max 40 + criteria max 20 = 60
    expect(s.total).toBeLessThanOrEqual(60);
    expect(s.total).toBe(Math.round((s.coherence + s.criteria) * 100) / 100);
  });

  it('coherence capped at 40', () => {
    const s = scoreListingProvisional(makeListing(), makeBrief());
    expect(s.coherence).toBeLessThanOrEqual(40);
  });

  it('criteria capped at 20 (5 each)', () => {
    const s = scoreListingProvisional(makeListing(), makeBrief());
    expect(s.criteria).toBeLessThanOrEqual(20);
    for (const v of [s.price, s.mileage, s.year, s.power]) {
      expect(v).toBeLessThanOrEqual(5);
    }
  });

  it('hard-kills a muscle car on young_license', () => {
    const brief = makeBrief({
      category: 'young_license',
      power: { mode: 'max', value: 115 },
      price: { mode: 'max', value: 8000 },
    });
    const m3 = makeListing({ title: 'BMW M3', brand: 'BMW', model: 'M3', power: 420 });
    const s = scoreListingProvisional(m3, brief);
    expect(s.coherence).toBe(0);
  });

  it('never returns NaN on missing values', () => {
    const s = scoreListingProvisional(
      makeListing({ price: null, mileage: null, year: null, power: null }),
      makeBrief(),
    );
    for (const v of [s.total, s.coherence, s.criteria, s.price, s.mileage, s.year, s.power]) {
      expect(Number.isFinite(v)).toBe(true);
    }
  });
});

describe('comparison (phase 2)', () => {
  it('cheapest price gets the most comp points', () => {
    const brief = makeBrief();
    const cheap = makeEntry('a', makeListing({ price: 12000 }), brief);
    const mid = makeEntry('b', makeListing({ price: 18000 }), brief);
    const dear = makeEntry('c', makeListing({ price: 25000 }), brief);
    applyComparison([cheap, mid, dear]);
    expect(cheap.breakdown.compPrice).toBeGreaterThan(mid.breakdown.compPrice);
    expect(mid.breakdown.compPrice).toBeGreaterThan(dear.breakdown.compPrice);
    expect(cheap.breakdown.compPrice).toBe(8); // 1st place = full
  });

  it('most recent year gets the most comp points', () => {
    const brief = makeBrief();
    const old = makeEntry('a', makeListing({ year: 2015 }), brief);
    const recent = makeEntry('b', makeListing({ year: 2022 }), brief);
    applyComparison([old, recent]);
    expect(recent.breakdown.compYear).toBeGreaterThan(old.breakdown.compYear);
    expect(recent.breakdown.compYear).toBe(8);
  });

  it('highest power gets the most comp points', () => {
    const brief = makeBrief();
    const weak = makeEntry('a', makeListing({ power: 90 }), brief);
    const strong = makeEntry('b', makeListing({ power: 250 }), brief);
    applyComparison([weak, strong]);
    expect(strong.breakdown.compPower).toBeGreaterThan(weak.breakdown.compPower);
  });

  it('lowest mileage wins', () => {
    const brief = makeBrief();
    const low = makeEntry('a', makeListing({ mileage: 30000 }), brief);
    const high = makeEntry('b', makeListing({ mileage: 180000 }), brief);
    applyComparison([low, high]);
    expect(low.breakdown.compMileage).toBeGreaterThan(high.breakdown.compMileage);
  });

  it('ties share the points', () => {
    const brief = makeBrief();
    const a = makeEntry('a', makeListing({ price: 15000 }), brief);
    const b = makeEntry('b', makeListing({ price: 15000 }), brief);
    const c = makeEntry('c', makeListing({ price: 20000 }), brief);
    applyComparison([a, b, c]);
    // a and b tie for 1st → share 8 + 5 = 13 / 2 = 6.5 each
    expect(a.breakdown.compPrice).toBe(6.5);
    expect(b.breakdown.compPrice).toBe(6.5);
    // c is 3rd → 3 pts
    expect(c.breakdown.compPrice).toBe(3);
  });

  it('single-player gets half of each comp category', () => {
    const brief = makeBrief();
    const solo = makeEntry('a', makeListing(), brief);
    applyComparison([solo]);
    expect(solo.breakdown.comparison).toBe(20); // 5 × 4 for filled + 4 for equipment
  });

  it('total stays within 0..100', () => {
    const brief = makeBrief();
    const a = makeEntry('a', makeListing({ price: 10000, mileage: 30000, year: 2023, power: 500 }), brief);
    const b = makeEntry('b', makeListing({ price: 40000, mileage: 200000, year: 2010, power: 90 }), brief);
    applyComparison([a, b]);
    for (const e of [a, b]) {
      expect(e.breakdown.total).toBeGreaterThanOrEqual(0);
      expect(e.breakdown.total).toBeLessThanOrEqual(100);
    }
  });

  it('marks breakdowns as not provisional after comparison', () => {
    const brief = makeBrief();
    const a = makeEntry('a', makeListing(), brief);
    const b = makeEntry('b', makeListing(), brief);
    applyComparison([a, b]);
    expect(a.breakdown.provisional).toBe(false);
    expect(b.breakdown.provisional).toBe(false);
  });
});

describe('equipmentScore', () => {
  it('rewards high-end trim keywords', () => {
    const low = equipmentScore(makeListing({ title: 'Clio Access' }));
    const high = equipmentScore(makeListing({ title: 'Range Rover Autobiography' }));
    expect(high).toBeGreaterThan(low);
  });

  it('rewards automatic gearbox', () => {
    const m = equipmentScore(makeListing({ gearbox: 'manual' }));
    const a = equipmentScore(makeListing({ gearbox: 'automatic' }));
    expect(a).toBeGreaterThan(m);
  });

  it('rewards large image galleries', () => {
    const few = equipmentScore(makeListing({ images: ['1', '2'] }));
    const many = equipmentScore(makeListing({ images: Array.from({ length: 20 }, (_, i) => String(i)) }));
    expect(many).toBeGreaterThan(few);
  });
});
