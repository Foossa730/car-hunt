import { describe, it, expect } from 'vitest';
import { parseYear, parseYearSmart } from '../src/scraping/adapters/base.js';

describe('parseYear', () => {
  it('extracts a plain year', () => {
    expect(parseYear('2023')).toBe(2023);
    expect(parseYear('First registration: 2019')).toBe(2019);
  });
  it('rejects years before 1990', () => {
    expect(parseYear('© 1985 Example')).toBe(null);
  });
});

describe('parseYearSmart', () => {
  it('picks the most frequent plausible year and ignores footer 2000', () => {
    // Simulates an AS24 page: car is 2023, but "© 2000-2024" appears in the footer.
    const text = `
      Audi RS3 Sportback 2023
      Mise en circulation 05/2023
      2023 400 ch
      © 2000-2024 AutoScout24
      Tous droits réservés
    `;
    const year = parseYearSmart(text);
    expect(year).toBe(2023);
  });

  it('returns null when no plausible year present', () => {
    expect(parseYearSmart('nothing but © 1850 here')).toBe(null);
  });

  it('prefers the most recent year in case of tie', () => {
    const text = '2010 2023 random stuff 2010 2023';
    // Both 2010 and 2023 appear twice → tie → pick more recent
    expect(parseYearSmart(text)).toBe(2023);
  });
});
