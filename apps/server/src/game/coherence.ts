import type { BriefCategory, Listing } from '@car-hunt/shared';

/**
 * Coherence scoring: for each brief category we define signals that a listing
 * FITS the vibe ('pros') or CLASHES with it ('cons'). Each signal is a function
 * that returns +1 / -1 / 0 based on the listing attributes.
 *
 * Final coherence score (0..70):
 *   base = 50
 *   each satisfied 'pro' adds weight
 *   each triggered 'con' subtracts weight (harder)
 *   clamped 0..70
 *
 * Design choice: cons are ~1.5x harsher than pros — we want to punish bad
 * matches more than we reward average ones. Obvious clashes (e.g. 4x4 on a
 * circuit brief) push the score close to 0.
 */

type Signal = {
  label: string;
  weight: number;
  test: (l: Listing) => boolean;
};

interface CategoryRules {
  pros: Signal[];      // things that make it fit
  cons: Signal[];      // things that break the fit
  hardKills?: Array<{ label: string; test: (l: Listing) => boolean }>; // automatic 0
}

// ================= helpers on Listing =================

const textOf = (l: Listing): string =>
  [l.title, l.brand, l.model, l.version].filter(Boolean).join(' ').toLowerCase();

const hasAny = (l: Listing, keywords: string[]): boolean => {
  const t = textOf(l);
  return keywords.some(k => t.includes(k.toLowerCase()));
};

const isSUV = (l: Listing): boolean =>
  hasAny(l, [
    'suv', 'crossover',
    'duster', 'kadjar', 'qashqai', 'tiguan', 'kuga', 'tucson',
    'sportage', 'rav4', 'x-trail', '3008', '5008', '2008', '4008', 'captur',
    'arkana', 'bronco', 'defender', 'range rover', 'land cruiser', 'patrol',
    'cayenne', 'macan', 'x1', 'x3', 'x5', 'x6', 'x7', 'q3', 'q5', 'q7', 'q8',
    'glc', 'gla', 'gle', 'gls', 'g-class', 'ateca', 'karoq', 'kodiaq',
    'tiguan', 'touareg', 'yeti', 'juke', 'hr-v', 'cr-v', 'xc40', 'xc60', 'xc90',
    'q2', 'q4', 'evoque', 'velar', 'sportage', 'santa fe', 'kona', 'stonic',
  ]);

const isCompactCity = (l: Listing): boolean =>
  hasAny(l, [
    'clio', '208', '206', '207', 'twingo', 'c3', 'polo', 'fiesta', 'up!',
    'corsa', 'ibiza', 'fabia', 'panda', '500', 'aygo', 'c1', 'picanto',
    'i10', 'i20', 'micra', 'mii', 'citigo', 'yaris',
  ]);

const isSport = (l: Listing): boolean =>
  hasAny(l, [
    'rs', 'rs3', 'rs4', 'rs5', 'rs6', 'rs7', 's3', 's4', 's5', 'm2', 'm3', 'm4', 'm5',
    'm8', 'amg', 'gt', 'gti', 'gtd', 'gtr', 'cup', 'type r', 'wrx', 'sti',
    'megane rs', 'clio rs', 'cupra', 'abarth', '911', 'cayman', 'boxster',
    'corvette', 'mustang', 'challenger', 'z4', 'supra', 'nsx', 'r8', 'huracan',
    'f-type', 'giulia qv', 'sportback', 'coupe', 'coupé', 'gts', 'turbo',
    'v8', 'v10', 'v12', 'n-line', 'st-line', 'focus rs', 'focus st',
  ]);

const isUtility = (l: Listing): boolean =>
  hasAny(l, [
    'berlingo', 'partner', 'kangoo', 'doblo', 'combo', 'caddy', 'transit',
    'trafic', 'master', 'ducato', 'jumper', 'boxer', 'sprinter', 'crafter',
    'vito', 'vivaro', 'l1h1', 'l2h2', 'fourgon', 'utilitaire', 'expert',
    'jumpy', 'proace', 'nv200', 'nv300', 'nv400',
  ]);

const isFamilyBreakMonospace = (l: Listing): boolean => {
  if ((l.seats ?? 0) >= 7) return true;
  return hasAny(l, [
    'break', 'sw ', 'estate', 'tourer', 'touring', 'avant', 'kombi',
    'monospace', 'scenic', 'espace', 'sharan', 'alhambra', 'galaxy',
    'multivan', 'zafira', 'c-max', 's-max', 'grand picasso', 'touran',
    '5008', '7 places', '7 seats',
  ]);
};

const isElectric = (l: Listing): boolean => l.fuel === 'electric';
const isHybrid = (l: Listing): boolean => l.fuel === 'hybrid';
const isDiesel = (l: Listing): boolean => l.fuel === 'diesel';
const isGasoline = (l: Listing): boolean => l.fuel === 'gasoline';

const isHighPower = (l: Listing, threshold = 250): boolean =>
  (l.power ?? 0) >= threshold;
const isLowPower = (l: Listing, threshold = 100): boolean =>
  l.power != null && l.power < threshold;

const isPremiumBrand = (l: Listing): boolean => {
  const b = (l.brand ?? '').toLowerCase();
  return [
    'audi', 'bmw', 'mercedes', 'mercedes-benz', 'porsche', 'lexus', 'jaguar',
    'land rover', 'range rover', 'volvo', 'maserati', 'bentley', 'ferrari',
    'lamborghini', 'aston martin', 'rolls-royce', 'tesla', 'polestar',
    'genesis', 'infiniti', 'alfa romeo', 'ds',
  ].some(p => b.includes(p));
};

const isBudgetBrand = (l: Listing): boolean => {
  const b = (l.brand ?? '').toLowerCase();
  return ['dacia', 'lada', 'mg', 'ssangyong'].some(p => b.includes(p));
};

const has4wd = (l: Listing): boolean =>
  hasAny(l, ['4x4', '4wd', 'quattro', 'xdrive', 'x-drive', '4matic', 'allrad', 'awd']);

// ================= rules per category =================

const RULES: Record<BriefCategory, CategoryRules> = {

  // Familial, break, monospace, enfants + vacances
  family: {
    pros: [
      { label: 'Break ou monospace', weight: 15, test: isFamilyBreakMonospace },
      { label: 'SUV familial (≥5 places)', weight: 10, test: l => isSUV(l) && (l.seats ?? 5) >= 5 },
      { label: 'Boîte auto (confort)', weight: 5, test: l => l.gearbox === 'automatic' },
      { label: 'Diesel (longs trajets)', weight: 5, test: isDiesel },
      { label: 'Marque fiable grand public', weight: 4, test: l => !isPremiumBrand(l) && !isBudgetBrand(l) },
    ],
    cons: [
      { label: 'Sportive 2 portes', weight: 25, test: l => isSport(l) && (l.doors ?? 4) <= 2 },
      { label: 'Coupé', weight: 18, test: l => hasAny(l, ['coupe', 'coupé', 'cabriolet', 'roadster', 'spyder', 'convertible']) },
      { label: 'Très faible puissance (<90ch) avec famille', weight: 8, test: l => isLowPower(l, 90) },
      { label: 'Utilitaire pur', weight: 15, test: isUtility },
    ],
  },

  // Premium, cuir, cockpit, resto-voiturier
  premium: {
    pros: [
      { label: 'Marque premium', weight: 25, test: isPremiumBrand },
      { label: 'Boîte automatique', weight: 10, test: l => l.gearbox === 'automatic' },
      { label: 'Berline / SUV haut de gamme', weight: 8, test: l => isSUV(l) || hasAny(l, ['berline', 'sedan', 'classe ', 'série ', 'a4', 'a5', 'a6', 'a7', 'a8', '3 series', '5 series', '7 series']) },
      { label: 'Puissance respectable (≥180ch)', weight: 5, test: l => (l.power ?? 0) >= 180 },
    ],
    cons: [
      { label: 'Marque budget (Dacia, MG…)', weight: 40, test: isBudgetBrand },
      { label: 'Utilitaire', weight: 25, test: isUtility },
      { label: 'Petite citadine', weight: 20, test: isCompactCity },
      { label: 'Boîte manuelle', weight: 5, test: l => l.gearbox === 'manual' },
    ],
  },

  // Sportive pur circuit, pousse vraiment
  sport: {
    pros: [
      { label: 'Badge sportif identifié', weight: 25, test: isSport },
      { label: 'Grosse puissance (≥250ch)', weight: 15, test: l => isHighPower(l, 250) },
      { label: 'Coupé / 2 portes', weight: 10, test: l => (l.doors ?? 4) <= 2 || hasAny(l, ['coupe', 'coupé']) },
      { label: 'Boîte auto rapide / DSG', weight: 5, test: l => l.gearbox === 'automatic' },
      { label: 'Essence (préféré circuit)', weight: 5, test: isGasoline },
    ],
    cons: [
      { label: 'SUV / 4x4 lourd', weight: 40, test: isSUV },
      { label: 'Monospace / break familial', weight: 35, test: isFamilyBreakMonospace },
      { label: 'Utilitaire', weight: 45, test: isUtility },
      { label: 'Diesel peu sportif', weight: 10, test: l => isDiesel(l) && !isSport(l) },
      { label: 'Faible puissance (<150ch)', weight: 15, test: l => isLowPower(l, 150) },
      { label: 'Citadine', weight: 20, test: isCompactCity },
    ],
    hardKills: [
      { label: 'Utilitaire pur', test: isUtility },
    ],
  },

  // Utilitaire, fourgon, artisan
  utility: {
    pros: [
      { label: 'Utilitaire identifié', weight: 35, test: isUtility },
      { label: 'Diesel (conso + couple)', weight: 10, test: isDiesel },
      { label: 'Break à gros coffre', weight: 8, test: l => hasAny(l, ['break', 'estate', 'tourer']) },
    ],
    cons: [
      { label: 'Sportive', weight: 40, test: isSport },
      { label: 'Coupé / cabriolet', weight: 35, test: l => hasAny(l, ['coupe', 'coupé', 'cabriolet', 'roadster']) },
      { label: 'Petite citadine', weight: 20, test: isCompactCity },
      { label: 'Marque premium luxe', weight: 15, test: l => isPremiumBrand(l) && hasAny(l, ['amg', 'rs', 'm3', 'm4', 'm5']) },
    ],
  },

  // Daily, métro-boulot-dodo, sobre, fiable
  daily: {
    pros: [
      { label: 'Citadine ou compacte', weight: 15, test: isCompactCity },
      { label: 'Hybride ou électrique (sobriété)', weight: 12, test: l => isHybrid(l) || isElectric(l) },
      { label: 'Marque fiable grand public', weight: 8, test: l => !isPremiumBrand(l) && !isBudgetBrand(l) },
      { label: 'Faible cylindrée (≤1500 cm³)', weight: 5, test: l => (l.displacement ?? 9999) <= 1500 },
    ],
    cons: [
      { label: 'Sportive avec grosse conso', weight: 30, test: l => isSport(l) && (l.power ?? 0) >= 250 },
      { label: 'Utilitaire (pas prévu pour daily)', weight: 15, test: isUtility },
      { label: 'Gros SUV premium', weight: 15, test: l => isSUV(l) && isPremiumBrand(l) },
      { label: 'Grosse cylindrée (>2500 cm³)', weight: 10, test: l => (l.displacement ?? 0) > 2500 },
    ],
  },

  // Gros rouleur, autoroute, 45k km/an
  high_mileage: {
    pros: [
      { label: 'Diesel (parfait autoroute)', weight: 25, test: isDiesel },
      { label: 'Berline / break confort', weight: 15, test: l => hasAny(l, ['berline', 'break', 'estate', 'sedan', 'touring', 'avant', 'sw ']) },
      { label: 'Boîte auto (confort long)', weight: 8, test: l => l.gearbox === 'automatic' },
      { label: 'Puissance suffisante (≥140ch)', weight: 6, test: l => (l.power ?? 0) >= 140 },
    ],
    cons: [
      { label: 'Sportive 2 portes', weight: 30, test: l => isSport(l) && (l.doors ?? 4) <= 2 },
      { label: 'Électrique (autonomie autoroute limite)', weight: 12, test: isElectric },
      { label: 'Citadine pas faite pour autoroute', weight: 15, test: isCompactCity },
      { label: 'Cabriolet', weight: 20, test: l => hasAny(l, ['cabriolet', 'roadster', 'spyder', 'convertible']) },
    ],
  },

  // Jeune permis, petit budget, peu puissant
  young_license: {
    pros: [
      { label: 'Citadine', weight: 20, test: isCompactCity },
      { label: 'Puissance raisonnable (<115ch)', weight: 18, test: l => (l.power ?? 999) < 115 },
      { label: 'Essence (assurance moins chère)', weight: 6, test: isGasoline },
      { label: 'Marque grand public', weight: 4, test: l => !isPremiumBrand(l) && !isBudgetBrand(l) },
    ],
    cons: [
      { label: 'Grosse puissance (jeune permis !)', weight: 45, test: l => (l.power ?? 0) >= 150 },
      { label: 'Sportive', weight: 40, test: isSport },
      { label: 'Marque premium', weight: 15, test: isPremiumBrand },
      { label: 'SUV gros gabarit', weight: 15, test: l => isSUV(l) && (l.power ?? 0) > 150 },
    ],
    hardKills: [
      { label: 'Voiture trop puissante pour jeune permis (>200ch)', test: l => (l.power ?? 0) > 200 },
    ],
  },

  // Kéké, sortie McDo, rond-point nocturne
  keke: {
    pros: [
      { label: 'Sportive / badge sportif', weight: 25, test: isSport },
      { label: 'Puissance fun (≥160ch)', weight: 15, test: l => (l.power ?? 0) >= 160 },
      { label: 'Coupé / berline basse', weight: 10, test: l => hasAny(l, ['coupe', 'coupé', 'berline', 'sedan']) },
      { label: 'Allemande / BMW/Audi culte', weight: 8, test: l => hasAny(l, ['bmw', 'audi', 'golf']) },
    ],
    cons: [
      { label: 'Utilitaire', weight: 40, test: isUtility },
      { label: 'Monospace 7 places', weight: 40, test: l => (l.seats ?? 0) >= 7 },
      { label: 'Break familial sans puissance', weight: 25, test: l => isFamilyBreakMonospace(l) && (l.power ?? 0) < 200 },
      { label: 'Électrique silencieuse', weight: 10, test: isElectric },
      { label: 'Hybride sage', weight: 8, test: isHybrid },
    ],
  },

  // Montagne, ski, chalet
  mountain: {
    pros: [
      { label: '4x4 / transmission intégrale', weight: 30, test: has4wd },
      { label: 'SUV / crossover', weight: 20, test: isSUV },
      { label: 'Grand coffre / break', weight: 8, test: l => hasAny(l, ['break', 'estate', 'sw ', 'touring']) },
      { label: 'Bonne puissance (≥150ch)', weight: 5, test: l => (l.power ?? 0) >= 150 },
    ],
    cons: [
      { label: 'Sportive basse 2 roues motrices', weight: 35, test: l => isSport(l) && !has4wd(l) },
      { label: 'Cabriolet', weight: 40, test: l => hasAny(l, ['cabriolet', 'roadster', 'spyder', 'convertible']) },
      { label: 'Citadine fragile', weight: 15, test: isCompactCity },
    ],
  },

  // Roadtrip, vacances, autoroute
  roadtrip: {
    pros: [
      { label: 'Break / SUV spacieux', weight: 18, test: l => isSUV(l) || hasAny(l, ['break', 'estate', 'touring', 'sw ']) },
      { label: 'Boîte auto (confort)', weight: 10, test: l => l.gearbox === 'automatic' },
      { label: 'Diesel ou hybride (conso route)', weight: 10, test: l => isDiesel(l) || isHybrid(l) },
      { label: 'Puissance suffisante (≥130ch)', weight: 5, test: l => (l.power ?? 0) >= 130 },
    ],
    cons: [
      { label: 'Sportive 2 portes petit coffre', weight: 30, test: l => isSport(l) && (l.doors ?? 4) <= 2 },
      { label: 'Citadine pas confort', weight: 15, test: isCompactCity },
      { label: 'Électrique (autoroute + bornes)', weight: 10, test: isElectric },
    ],
  },

  // Businessman, costume, berline sobre
  business: {
    pros: [
      { label: 'Berline premium', weight: 25, test: l => isPremiumBrand(l) && hasAny(l, ['berline', 'sedan', 'a4', 'a6', 'serie 3', 'série 3', 'serie 5', 'série 5', 'classe c', 'classe e']) },
      { label: 'Marque premium', weight: 15, test: isPremiumBrand },
      { label: 'Boîte automatique', weight: 10, test: l => l.gearbox === 'automatic' },
      { label: 'Couleur sobre', weight: 4, test: l => hasAny(l, ['noir', 'gris', 'blanc', 'anthracite', 'argent', 'black', 'grey', 'silver', 'white']) },
    ],
    cons: [
      { label: 'Sportive voyante', weight: 25, test: l => isSport(l) && hasAny(l, ['rs', 'm3', 'm4', 'amg', 'gt-r', 'gtr']) },
      { label: 'Utilitaire', weight: 35, test: isUtility },
      { label: 'Monospace / 7 places', weight: 20, test: isFamilyBreakMonospace },
      { label: 'Marque budget', weight: 25, test: isBudgetBrand },
      { label: 'Citadine trop petite', weight: 15, test: isCompactCity },
    ],
  },

  // Jackpot, gros billet, flambe
  jackpot: {
    pros: [
      { label: 'Voiture d\'exception', weight: 30, test: l => hasAny(l, ['porsche', 'ferrari', 'lamborghini', 'aston martin', 'bentley', 'maserati', 'mclaren', 'rolls-royce']) },
      { label: 'Marque premium', weight: 15, test: isPremiumBrand },
      { label: 'Grosse puissance (≥300ch)', weight: 15, test: l => (l.power ?? 0) >= 300 },
      { label: 'Sportive identifiée', weight: 10, test: isSport },
    ],
    cons: [
      { label: 'Marque budget', weight: 45, test: isBudgetBrand },
      { label: 'Utilitaire', weight: 40, test: isUtility },
      { label: 'Petite citadine', weight: 35, test: isCompactCity },
      { label: 'Faible puissance (<180ch)', weight: 20, test: l => isLowPower(l, 180) },
    ],
  },

  // Showoff, impressionner, beau-frère
  showoff: {
    pros: [
      { label: 'Marque premium', weight: 20, test: isPremiumBrand },
      { label: 'Grosse puissance (≥280ch)', weight: 15, test: l => (l.power ?? 0) >= 280 },
      { label: 'Badge sportif', weight: 12, test: isSport },
      { label: 'Coupé / cabriolet style', weight: 8, test: l => hasAny(l, ['coupe', 'coupé', 'cabriolet', 'roadster']) },
      { label: 'SUV premium imposant', weight: 8, test: l => isSUV(l) && isPremiumBrand(l) },
    ],
    cons: [
      { label: 'Marque budget', weight: 40, test: isBudgetBrand },
      { label: 'Utilitaire', weight: 35, test: isUtility },
      { label: 'Petite citadine', weight: 25, test: isCompactCity },
      { label: 'Faible puissance', weight: 15, test: l => isLowPower(l, 150) },
    ],
  },
};

// ================= public API =================

export interface CoherenceScore {
  value: number;                // 0..70
  pros: string[];               // triggered positives
  cons: string[];               // triggered negatives
  hardKill?: string;            // hard-kill reason if any
}

const MAX_COHERENCE = 70;

export function scoreCoherence(listing: Listing, category: BriefCategory): CoherenceScore {
  const rules = RULES[category];
  if (!rules) {
    // Unknown category: neutral mid-score rather than 0
    return { value: 35, pros: [], cons: [] };
  }

  // Hard kills short-circuit everything
  if (rules.hardKills) {
    for (const hk of rules.hardKills) {
      if (hk.test(listing)) {
        return { value: 0, pros: [], cons: [], hardKill: hk.label };
      }
    }
  }

  const triggeredPros: string[] = [];
  const triggeredCons: string[] = [];
  let score = 50; // neutral base

  for (const s of rules.pros) {
    if (s.test(listing)) {
      score += s.weight;
      triggeredPros.push(s.label);
    }
  }
  for (const s of rules.cons) {
    if (s.test(listing)) {
      score -= s.weight * 1.5; // cons hit ~1.5x harder
      triggeredCons.push(s.label);
    }
  }

  // Map 0..100 neutral scale onto 0..70 bounded
  const clamped = Math.max(0, Math.min(100, score));
  const value = Math.round((clamped / 100) * MAX_COHERENCE * 100) / 100;

  return { value, pros: triggeredPros, cons: triggeredCons };
}
