import type { CheerioAPI } from 'cheerio';
import type { Listing } from '@car-hunt/shared';
import type { AdapterInput, SiteAdapter } from './base.js';
import { detectFuel, detectGearbox, normalizePower, parseNumber, parseYear, parseYearSmart } from './base.js';

/**
 * AutoScout24 extraction.
 *
 * Strategy: merge 3 sources, earlier sources win.
 *   1. JSON-LD (Vehicle / Product / Offer) — most reliable when present
 *   2. data-testid DOM selectors — stable enough on AS24
 *   3. Regex on full page text — last resort
 *
 * Extracts a rich set: brand, model, color, displacement, doors, seats,
 * owners, CO2, consumption, location, seller type, and full image gallery.
 */
export const autoscout24Adapter: SiteAdapter = {
  domain: 'autoscout24',
  matches(url: URL) {
    return /(^|\.)autoscout24\./i.test(url.hostname);
  },
  extract({ $ }: AdapterInput): Partial<Listing> {
    const result: Partial<Listing> = { images: [] };
    const sources: Set<string> = new Set();

    // ---------- 1. JSON-LD ----------
    const fromJsonLd = extractJsonLd($);
    if (fromJsonLd) {
      sources.add('jsonld');
      mergeInto(result, fromJsonLd);
    }

    // ---------- 2. DOM selectors ----------
    const fromDom = extractDom($);
    if (Object.keys(fromDom).length > 0) {
      sources.add('dom');
      mergeInto(result, fromDom);
    }

    // ---------- 3. Regex fallback on plain text ----------
    const text = $('body').text();
    const fromRegex = extractRegex(text);
    if (Object.keys(fromRegex).length > 0) {
      sources.add('regex');
      mergeInto(result, fromRegex);
    }

    // Derive fuel / gearbox from the whole text if still unknown
    if (!result.fuel || result.fuel === 'unknown') result.fuel = detectFuel(text);
    if (!result.gearbox || result.gearbox === 'unknown') result.gearbox = detectGearbox(text);

    // Primary image = first in gallery
    if (!result.imageUrl) {
      result.imageUrl = result.images && result.images.length > 0 ? result.images[0]! : null;
    }

    // Derive brand/model from title if missing
    if (!result.brand && result.title) {
      const guess = guessBrandFromTitle(result.title);
      if (guess) {
        result.brand = guess.brand;
        if (!result.model) result.model = guess.model;
      }
    }

    result.extractionMethod =
      sources.size > 1 ? 'mixed' : ((sources.values().next().value as Listing['extractionMethod']) ?? 'regex');

    return result;
  },
};

// ================= HELPERS =================

/** Merge source into target: only fill missing/empty fields, except arrays which get unioned. */
function mergeInto(target: Partial<Listing>, source: Partial<Listing>): void {
  for (const [k, v] of Object.entries(source)) {
    if (v == null) continue;
    const key = k as keyof Listing;
    if (key === 'images' && Array.isArray(v)) {
      const existing = (target.images ?? []) as string[];
      const merged = [...existing];
      for (const u of v) if (typeof u === 'string' && !merged.includes(u)) merged.push(u);
      target.images = merged;
      continue;
    }
    // @ts-expect-error dynamic merge
    if (target[key] == null || target[key] === 'unknown' || target[key] === '') target[key] = v;
  }
}

// ========== JSON-LD ==========

function extractJsonLd($: CheerioAPI): Partial<Listing> | null {
  const scripts = $('script[type="application/ld+json"]');
  if (scripts.length === 0) return null;

  const acc: Partial<Listing> = { images: [] };
  scripts.each((_, el) => {
    const raw = $(el).contents().text().trim();
    if (!raw) return;
    let parsed: unknown;
    try {
      parsed = JSON.parse(raw);
    } catch {
      return;
    }
    const nodes = Array.isArray(parsed) ? parsed : [parsed];
    for (const node of nodes) readNode(node, acc);
  });

  const hasImages = acc.images && acc.images.length > 0;
  return Object.keys(acc).length > 1 || hasImages ? acc : null;
}

function readNode(node: any, acc: Partial<Listing>): void {
  if (!node || typeof node !== 'object') return;

  if (Array.isArray(node['@graph'])) {
    for (const sub of node['@graph']) readNode(sub, acc);
  }

  const type = node['@type'];
  const typeStr = Array.isArray(type) ? type.join(',') : String(type ?? '');

  // Vehicle / Car / Product
  if (/Vehicle|Car|Product/i.test(typeStr) || node.vehicleModelDate || node.mileageFromOdometer) {
    if (!acc.title && typeof node.name === 'string') acc.title = node.name.slice(0, 240);

    // Images: collect everything
    if (node.image) {
      const imgs = Array.isArray(node.image) ? node.image : [node.image];
      for (const img of imgs) {
        const u = typeof img === 'string' ? img : img?.url;
        if (typeof u === 'string' && /^https?:/.test(u)) {
          acc.images = acc.images ?? [];
          if (!acc.images.includes(u)) acc.images.push(u);
        }
      }
    }

    if (!acc.year) {
      const y =
        node.vehicleModelDate ??
        node.productionDate ??
        node.releaseDate ??
        node.dateVehicleFirstRegistered;
      acc.year = parseYear(typeof y === 'string' ? y : null);
    }

    if (!acc.mileage && node.mileageFromOdometer) {
      const v = node.mileageFromOdometer.value ?? node.mileageFromOdometer;
      acc.mileage = parseNumber(String(v));
    }

    // Engine → power + displacement + fuel
    if (node.vehicleEngine) {
      const eng = Array.isArray(node.vehicleEngine) ? node.vehicleEngine[0] : node.vehicleEngine;
      if (eng) {
        if (!acc.power && eng.enginePower) {
          const powers = Array.isArray(eng.enginePower) ? eng.enginePower : [eng.enginePower];
          let hp: number | null = null;
          let kw: number | null = null;
          for (const p of powers) {
            const unit = String(p.unitText ?? p.unitCode ?? '').toLowerCase();
            const val = parseNumber(String(p.value ?? ''));
            if (!val) continue;
            if (unit.includes('kw')) kw = val;
            else if (unit.includes('hp') || unit.includes('ch') || unit.includes('ps')) hp = val;
          }
          acc.power = normalizePower(hp, kw);
        }
        if (!acc.displacement && eng.engineDisplacement) {
          const v = eng.engineDisplacement.value ?? eng.engineDisplacement;
          acc.displacement = parseNumber(String(v));
        }
        if ((!acc.fuel || acc.fuel === 'unknown') && typeof eng.fuelType === 'string') {
          acc.fuel = detectFuel(eng.fuelType);
        }
      }
    }

    if ((!acc.fuel || acc.fuel === 'unknown') && typeof node.fuelType === 'string') {
      acc.fuel = detectFuel(node.fuelType);
    }
    if ((!acc.gearbox || acc.gearbox === 'unknown') && typeof node.vehicleTransmission === 'string') {
      acc.gearbox = detectGearbox(node.vehicleTransmission);
    }

    // Brand / Model
    if (!acc.brand && node.brand) {
      acc.brand = typeof node.brand === 'string' ? node.brand : node.brand.name ?? null;
    }
    if (!acc.model) {
      if (typeof node.model === 'string') acc.model = node.model;
      else if (node.model?.name) acc.model = node.model.name;
    }

    // Color
    if (!acc.color && typeof node.color === 'string') acc.color = node.color;

    // Seats / Doors
    if (!acc.seats && node.seatingCapacity) acc.seats = parseNumber(String(node.seatingCapacity));
    if (!acc.doors && node.numberOfDoors) acc.doors = parseNumber(String(node.numberOfDoors));

    // Previous owners
    if (!acc.owners && node.numberOfPreviousOwners != null) {
      acc.owners = parseNumber(String(node.numberOfPreviousOwners));
    }

    // CO2 / consumption
    if (!acc.co2 && (node.emissionsCO2 ?? node.vehicleEmissionsCO2)) {
      acc.co2 = parseNumber(String(node.emissionsCO2 ?? node.vehicleEmissionsCO2));
    }
    if (!acc.consumption && node.fuelConsumption) {
      const fc = node.fuelConsumption.value ?? node.fuelConsumption;
      acc.consumption = parseNumber(String(fc));
    }
  }

  // Offer (price + seller + location)
  if (/Offer/i.test(typeStr) || node.priceCurrency) {
    if (!acc.price) acc.price = parseNumber(String(node.price ?? ''));
    if (!acc.sellerType && node.seller) {
      const sellerType = String(node.seller['@type'] ?? '').toLowerCase();
      if (sellerType.includes('auto') || sellerType.includes('dealer') || sellerType.includes('organization')) {
        acc.sellerType = 'dealer';
      } else if (sellerType.includes('person')) {
        acc.sellerType = 'private';
      }
      const addr = node.seller.address;
      if (!acc.location && addr) {
        const city = addr.addressLocality ?? addr.addressRegion ?? null;
        if (typeof city === 'string') acc.location = city;
      }
    }
  }

  // Nested offers
  if (node.offers) {
    const offers = Array.isArray(node.offers) ? node.offers : [node.offers];
    for (const o of offers) readNode(o, acc);
  }
}

// ========== DOM ==========

function extractDom($: CheerioAPI): Partial<Listing> {
  const out: Partial<Listing> = { images: [] };

  out.title =
    $('h1').first().text().trim() ||
    $('meta[property="og:title"]').attr('content')?.trim() ||
    null;

  // Price
  const priceText =
    $('[data-testid*="Price" i]').first().text() ||
    $('[class*="PriceInfo"]').first().text() ||
    $('meta[property="product:price:amount"]').attr('content') ||
    '';
  out.price = parseNumber(priceText);

  // Mileage
  const mileageText =
    $('[data-testid*="mileage" i]').first().text() ||
    $('[data-testid*="VehicleOverview"]:contains("km")').first().text() ||
    '';
  const mMatch = mileageText.match(/([\d.,\s]+)\s*km/i);
  out.mileage = mMatch ? parseNumber(mMatch[1]!) : null;

  // Year / first registration — AS24 uses MM/YYYY format in the overview grid
  const yearText =
    $('[data-testid*="firstRegistration" i]').first().text() ||
    $('[data-testid*="FirstRegistration" i]').first().text() ||
    $('[data-testid*="year" i]').first().text() ||
    '';
  // Try MM/YYYY first, then fall back to plain 4-digit
  const mmYYYY = yearText.match(/\b(?:0[1-9]|1[0-2])\/(19[9]\d|20[0-3]\d)\b/);
  if (mmYYYY) {
    out.year = Number.parseInt(mmYYYY[1]!, 10);
  } else {
    out.year = parseYear(yearText);
  }

  // Power
  const powerText =
    $('[data-testid*="power" i]').first().text() ||
    $('[data-testid*="Power" i]').first().text() ||
    '';
  const hp = powerText.match(/(\d{2,4})\s*(?:ch|hp|ps|bhp)/i);
  const kw = powerText.match(/(\d{2,4})\s*kw/i);
  out.power = normalizePower(hp ? parseNumber(hp[1]!) : null, kw ? parseNumber(kw[1]!) : null);

  // Gallery — grab every img that looks like a listing photo
  const imgSet = new Set<string>();
  $('img').each((_, el) => {
    const attrSrc = $(el).attr('src') ?? $(el).attr('data-src');
    const srcset = $(el).attr('srcset');
    const fromSrcset = srcset ? srcset.split(',')[0]?.trim().split(' ')[0] : undefined;
    const src = attrSrc ?? fromSrcset;
    if (typeof src !== 'string') return;
    if (/autoscout24|as24|cdn/i.test(src) && /^https?:/.test(src)) imgSet.add(src);
  });
  const og = $('meta[property="og:image"]').attr('content');
  if (og) imgSet.add(og);
  out.images = [...imgSet].slice(0, 20);

  // Location
  const loc =
    $('[data-testid*="location" i]').first().text().trim() ||
    $('address').first().text().trim() ||
    null;
  if (loc) out.location = loc.slice(0, 120);

  // Owners
  const ownerText =
    $('[data-testid*="previousOwner" i], [data-testid*="owners" i]').first().text() || '';
  if (ownerText) out.owners = parseNumber(ownerText);

  // Color
  const colorText = $('[data-testid*="color" i], [data-testid*="Color" i]').first().text().trim();
  if (colorText) out.color = colorText.slice(0, 40);

  // Displacement
  const dispText = $('[data-testid*="displacement" i]').first().text();
  if (dispText) out.displacement = parseNumber(dispText);

  // Seats / doors
  const seatsText = $('[data-testid*="seats" i]').first().text();
  if (seatsText) out.seats = parseNumber(seatsText);
  const doorsText = $('[data-testid*="doors" i]').first().text();
  if (doorsText) out.doors = parseNumber(doorsText);

  return out;
}

// ========== Regex fallback ==========

function extractRegex(text: string): Partial<Listing> {
  const out: Partial<Listing> = {};

  const km = text.match(/(\d{1,3}(?:[\s.,]\d{3})+|\d{4,7})\s*km\b/i);
  if (km) out.mileage = parseNumber(km[1]!);

  // Prefer a "registration-like" pattern first (MM/YYYY), fall back to smart pick.
  const regMatch = text.match(/\b(?:0[1-9]|1[0-2])\/(19[9]\d|20[0-3]\d)\b/);
  if (regMatch) {
    out.year = Number.parseInt(regMatch[1]!, 10);
  } else {
    out.year = parseYearSmart(text);
  }

  const hp = text.match(/(\d{2,4})\s*(?:ch|hp|ps|bhp)\b/i);
  const kw = text.match(/(\d{2,4})\s*kw\b/i);
  out.power = normalizePower(hp ? parseNumber(hp[1]!) : null, kw ? parseNumber(kw[1]!) : null);

  const priceM = text.match(/€\s*(\d{1,3}(?:[\s.,]\d{3})+|\d{3,6})/);
  if (priceM) out.price = parseNumber(priceM[1]!);

  const co2 = text.match(/(\d{2,3})\s*g\/?\s*km/i);
  if (co2) out.co2 = parseNumber(co2[1]!);

  const cons = text.match(/(\d{1,2}[.,]\d)\s*l\s*\/\s*100\s*km/i);
  if (cons) out.consumption = Number(cons[1]!.replace(',', '.'));

  const disp = text.match(/(\d{3,4})\s*cm(?:³|3|\^3)/i);
  if (disp) out.displacement = parseNumber(disp[1]!);

  return out;
}

// ========== Title → brand/model ==========

const KNOWN_BRANDS = [
  'Audi', 'BMW', 'Mercedes-Benz', 'Mercedes', 'Volkswagen', 'VW', 'Peugeot',
  'Renault', 'Citroën', 'Citroen', 'Ford', 'Opel', 'Porsche', 'Toyota', 'Honda',
  'Nissan', 'Mazda', 'Hyundai', 'Kia', 'Seat', 'Škoda', 'Skoda', 'Fiat', 'Alfa Romeo',
  'Mini', 'Volvo', 'Dacia', 'Jeep', 'Range Rover', 'Land Rover', 'Jaguar', 'Lexus',
  'Tesla', 'Subaru', 'Suzuki', 'Mitsubishi', 'MG', 'Cupra', 'DS', 'Smart', 'Maserati',
  'Ferrari', 'Lamborghini', 'Bentley', 'Rolls-Royce', 'Aston Martin', 'Lotus',
  'Chevrolet', 'Chrysler', 'Dodge', 'Cadillac', 'Infiniti', 'Acura', 'Polestar',
];

function guessBrandFromTitle(title: string): { brand: string; model: string } | null {
  const lower = title.toLowerCase();
  for (const b of KNOWN_BRANDS) {
    const re = new RegExp(`\\b${b.toLowerCase().replace(/[-.]/g, '\\$&')}\\b`);
    if (re.test(lower)) {
      const idx = lower.indexOf(b.toLowerCase());
      const rest = title.slice(idx + b.length).trim().split(/\s+/).slice(0, 2).join(' ');
      return { brand: b, model: rest };
    }
  }
  return null;
}
