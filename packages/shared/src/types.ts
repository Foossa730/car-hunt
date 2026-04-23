// Shared types between web and server. Source of truth for game state.

export type RoomPhase = 'LOBBY' | 'ROUND' | 'RECAP' | 'PODIUM';

export type BriefCategory =
  | 'family'
  | 'premium'
  | 'sport'
  | 'utility'
  | 'daily'
  | 'high_mileage'
  | 'young_license'
  | 'keke'
  | 'mountain'
  | 'roadtrip'
  | 'business'
  | 'jackpot'
  | 'showoff';

export type CriterionMode = 'max' | 'min' | 'target';

export interface Criterion {
  mode: CriterionMode;
  value: number;
}

export interface Brief {
  id: string;
  category: BriefCategory;
  context: string;          // punchline humoristique
  price: Criterion;         // en euros
  mileage: Criterion;       // en km
  year: Criterion;
  power: Criterion;         // en chevaux
}

export type Fuel = 'gasoline' | 'diesel' | 'electric' | 'hybrid' | 'lpg' | 'unknown';
export type Gearbox = 'manual' | 'automatic' | 'unknown';

export interface Listing {
  sourceUrl: string;
  domain: string;
  title: string | null;
  price: number | null;      // EUR
  mileage: number | null;    // km
  year: number | null;       // année de 1ère immatriculation
  power: number | null;      // ch (hp)
  fuel: Fuel;
  gearbox: Gearbox;
  // --- details ---
  brand: string | null;
  model: string | null;
  version: string | null;    // finition/trim ex: "S line", "GT Line"
  color: string | null;
  displacement: number | null; // cylindrée en cm³
  doors: number | null;
  seats: number | null;
  owners: number | null;     // nombre de propriétaires précédents
  co2: number | null;        // g/km
  consumption: number | null;// l/100km combined
  location: string | null;   // ville / région vendeur
  sellerType: 'dealer' | 'private' | 'unknown';
  // --- medias ---
  imageUrl: string | null;   // image principale (rétrocompat)
  images: string[];          // toutes les images
  // --- meta ---
  manual: boolean;           // true si saisie manuelle
  extractionMethod: 'jsonld' | 'dom' | 'regex' | 'manual' | 'demo' | 'mixed';
}

export type SubmissionStatus =
  | { state: 'idle' }
  | { state: 'submitting' }
  | { state: 'extracting'; url: string }
  | { state: 'done'; listing: Listing; score: ScoreBreakdown }
  | { state: 'error'; url: string; message: string; needsManual: boolean };

export interface ScoreBreakdown {
  total: number;                // /100
  coherence: number;            // /40 — sémantique (cohérence avec le brief)
  criteria: number;             // /20 — critères chiffrés absolus (5 pts × 4)
  comparison: number;           // /40 — comparaison entre joueurs (8 pts × 5)
  // Detail of criteria (5 each)
  price: number;
  mileage: number;
  year: number;
  power: number;
  // Detail of comparison (8 each)
  compPrice: number;
  compMileage: number;
  compYear: number;
  compPower: number;
  compEquipment: number;
  notes: string[];              // explanations
  coherencePros?: string[];
  coherenceCons?: string[];
  coherenceHardKill?: string;
  comparisonNotes?: string[];   // explains why wins/loses in each category
  // Provisional score (pre-comparison) — shown during the round before recap
  provisional?: boolean;
}

export interface Player {
  id: string;                // socket id
  name: string;
  isHost: boolean;
  connected: boolean;
  totalScore: number;
}

export interface RoundResult {
  roundNumber: number;
  brief: Brief;
  submissions: Record<string, { listing: Listing; score: ScoreBreakdown }>;
  ranking: { playerId: string; score: number }[];
}

export interface RoomState {
  code: string;
  phase: RoomPhase;
  players: Player[];
  hostId: string;
  roundDurationSec: number;
  currentRound: number;      // 1..5
  totalRounds: number;
  brief: Brief | null;
  roundEndsAt: number | null;// epoch ms
  submissions: Record<string, SubmissionStatus>;
  lastRoundResult: RoundResult | null;
  history: RoundResult[];
}

// ===== SOCKET EVENTS =====

export interface ClientToServerEvents {
  'room:create': (payload: { name: string; roundDurationSec: number }, ack: (res: AckResult<{ code: string }>) => void) => void;
  'room:join': (payload: { code: string; name: string }, ack: (res: AckResult<{ code: string }>) => void) => void;
  'room:leave': () => void;
  'room:start': (ack: (res: AckResult) => void) => void;
  'round:submit_url': (payload: { url: string }, ack: (res: AckResult) => void) => void;
  'round:submit_manual': (payload: {
    sourceUrl: string;
    price: number;
    year: number;
    mileage: number;
    power: number;
  }, ack: (res: AckResult) => void) => void;
  'round:next': (ack: (res: AckResult) => void) => void;
  'room:rematch': (ack: (res: AckResult) => void) => void;
}

export interface ServerToClientEvents {
  'room:state': (state: RoomState) => void;
  'room:error': (payload: { message: string }) => void;
  'round:started': (payload: { brief: Brief; roundEndsAt: number; currentRound: number }) => void;
  'round:submission_update': (payload: { playerId: string; status: SubmissionStatus }) => void;
  'round:ended': (payload: RoundResult) => void;
  'game:ended': (payload: { history: RoundResult[]; ranking: { playerId: string; score: number }[] }) => void;
}

export type AckResult<T = undefined> =
  | { ok: true; data?: T }
  | { ok: false; error: string };

// Supported domains (allowlist)
export const SUPPORTED_DOMAINS = [
  'autoscout24.fr',
  'autoscout24.com',
  'autoscout24.de',
  'autoscout24.be',
  'autoscout24.it',
  'autoscout24.es',
  'autoscout24.nl',
];
