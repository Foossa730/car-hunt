import * as cheerio from 'cheerio';
import type { Listing } from '@car-hunt/shared';
import { config } from '../config.js';
import { logger } from '../logger.js';
import { newStealthContext } from './browser.js';
import { findAdapter } from './adapters/index.js';
import { getDemoListing } from '../demo/fixtures.js';
import { validateListingUrl } from './validators.js';

export interface ExtractResult {
  ok: true;
  listing: Listing;
}

export interface ExtractFailure {
  ok: false;
  error: string;
  partial?: Partial<Listing>;
  needsManual: true;
}

/**
 * Entry point used by the game server.
 * - Validates URL
 * - Short-circuits to demo fixtures if DEMO_MODE
 * - Otherwise runs Playwright, loads the adapter, merges result
 */
export async function extractListing(rawUrl: string): Promise<ExtractResult | ExtractFailure> {
  const v = validateListingUrl(rawUrl);
  if (!v.ok) {
    return { ok: false, error: v.error, needsManual: false as unknown as true };
  }
  const { url, domain } = v;

  if (config.demoMode) {
    const demo = getDemoListing(url.toString());
    return {
      ok: true,
      listing: { ...demo, sourceUrl: url.toString(), domain },
    };
  }

  const adapter = findAdapter(url);
  if (!adapter) {
    return { ok: false, error: `Aucun adaptateur pour ${domain}`, needsManual: true };
  }

  try {
    const html = await fetchWithPlaywright(url.toString());
    const $ = cheerio.load(html);
    const partial = adapter.extract({ url, html, $ });

    const listing: Listing = {
      sourceUrl: url.toString(),
      domain,
      title: partial.title ?? null,
      price: partial.price ?? null,
      mileage: partial.mileage ?? null,
      year: partial.year ?? null,
      power: partial.power ?? null,
      fuel: partial.fuel ?? 'unknown',
      gearbox: partial.gearbox ?? 'unknown',
      brand: partial.brand ?? null,
      model: partial.model ?? null,
      version: partial.version ?? null,
      color: partial.color ?? null,
      displacement: partial.displacement ?? null,
      doors: partial.doors ?? null,
      seats: partial.seats ?? null,
      owners: partial.owners ?? null,
      co2: partial.co2 ?? null,
      consumption: partial.consumption ?? null,
      location: partial.location ?? null,
      sellerType: partial.sellerType ?? 'unknown',
      imageUrl: partial.imageUrl ?? (partial.images?.[0] ?? null),
      images: partial.images ?? [],
      manual: false,
      extractionMethod: partial.extractionMethod ?? 'regex',
    };

    const numericHit = [listing.price, listing.mileage, listing.year, listing.power]
      .filter(v => v != null).length;

    if (numericHit === 0) {
      logger.warn({ url: url.toString() }, 'extraction produced no numeric fields');
      return {
        ok: false,
        error: "Impossible d'extraire les infos chiffrées (anti-bot ou structure inattendue). Utilise le fallback manuel.",
        partial: listing,
        needsManual: true,
      };
    }

    return { ok: true, listing };
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    logger.error({ err: msg, url: url.toString() }, 'extraction failed');
    return {
      ok: false,
      error: `Extraction échouée : ${msg}`,
      needsManual: true,
    };
  }
}

/**
 * Load the page with Playwright, 1 retry on navigation errors.
 * Returns the rendered HTML.
 */
async function fetchWithPlaywright(href: string): Promise<string> {
  const attempts = 2;
  let lastErr: unknown = null;
  for (let i = 0; i < attempts; i++) {
    const ctx = await newStealthContext();
    const page = await ctx.newPage();
    try {
      await page.goto(href, {
        waitUntil: 'domcontentloaded',
        timeout: config.scrapeTimeoutMs,
      });
      // Give JS a moment to hydrate — networkidle would be ideal but AS24 has long polling.
      await page.waitForLoadState('load', { timeout: config.scrapeTimeoutMs }).catch(() => {});
      // Try to wait for one of the usual containers, but don't hard-fail on absence.
      await page
        .waitForSelector('h1, [data-testid*="Price" i]', { timeout: 5000 })
        .catch(() => {});
      const html = await page.content();
      return html;
    } catch (err) {
      lastErr = err;
      logger.warn({ err: String(err), attempt: i + 1 }, 'playwright attempt failed');
    } finally {
      await page.close().catch(() => {});
      await ctx.close().catch(() => {});
    }
  }
  throw lastErr instanceof Error ? lastErr : new Error('Playwright failed');
}
