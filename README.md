# 🏁 Car Hunt

Jeu multijoueur en temps réel (2–4 joueurs, 5 manches) où les joueurs rivalisent pour trouver la **meilleure annonce AutoScout24** selon un brief humoristique. Scoring /100 transparent, extraction serveur robuste, mode démo offline.

---

## Architecture

```
car-hunt/
├── packages/shared/    # Types TypeScript partagés (Brief, Listing, RoomState, events socket)
├── apps/server/        # Node + Express + Socket.IO + Playwright
└── apps/web/           # Next.js 14 (App Router) + React + Tailwind
```

**Flux :**
1. Client ouvre un socket vers `apps/server`
2. Crée/rejoint une *room* avec un code à 5 lettres
3. L'hôte lance → le serveur tire un *brief* du générateur local et broadcast
4. Chaque joueur colle une URL AutoScout24
5. Le serveur charge la page avec **Playwright headless** et extrait les données (JSON-LD → sélecteurs DOM → regex)
6. Scoring côté serveur (source unique de vérité), broadcast à tous
7. Fin de manche quand tout le monde a soumis ou quand le timer expire
8. 5 manches → podium final

**État autoritatif côté serveur**. Le client ne fait qu'afficher. Aucune triche possible sur les scores.

---

## Pré-requis

- **Node.js ≥ 20**
- Connexion Internet (pour Playwright et AutoScout24) ou `DEMO_MODE=true` pour offline
- ~500 Mo de libre (téléchargement du Chromium headless)

---

## Installation

```bash
# À la racine du repo
npm install

# Télécharge le Chromium pour Playwright (~150 Mo, à faire une fois)
npm run install:browsers
```

## Variables d'environnement

Copier `.env.example` vers `.env` à la racine (valeurs par défaut OK pour dev local) :

| Variable | Défaut | Rôle |
|---|---|---|
| `PORT` | `4000` | Port du serveur |
| `CORS_ORIGIN` | `http://localhost:3000` | Origin autorisée pour le front |
| `DEMO_MODE` | `false` | Si `true`, renvoie des fixtures au lieu de scraper — utile offline |
| `SCRAPE_TIMEOUT_MS` | `15000` | Timeout Playwright par annonce |
| `PLAYWRIGHT_HEADLESS` | `true` | Mets `false` pour voir le navigateur (debug) |
| `NEXT_PUBLIC_SERVER_URL` | `http://localhost:4000` | URL du back vue du front |

Tu peux aussi mettre un `.env` dans `apps/server/` si tu préfères le séparer.

## Lancement

```bash
# Dans 2 terminaux, ou avec le script combiné :
npm run dev

# Séparément :
npm run dev -w apps/server   # http://localhost:4000
npm run dev -w apps/web      # http://localhost:3000
```

## Tests

```bash
npm run test
```

Tests unitaires sur le scoring (Vitest).

---

## Comment jouer

1. Un joueur ouvre `http://localhost:3000`, entre son pseudo, choisit la durée par manche (5–10 min), clique **Créer une partie**
2. Il obtient un **code à 5 lettres** (ex: `K7PQB`)
3. Les autres joueurs ouvrent la même URL, entrent leur pseudo + le code, cliquent **Rejoindre**
4. Quand au moins 2 joueurs sont connectés, l'hôte clique **Lancer**
5. À chaque manche :
   - un contexte humoristique + 4 critères (prix, km, année, puissance) s'affichent
   - chaque joueur va sur [autoscout24.fr](https://www.autoscout24.fr), trouve une annonce qui colle au brief, **copie l'URL** et la colle dans le champ
   - le serveur extrait les infos → le joueur voit son score provisoire
   - quand tous ont soumis (ou timer écoulé), les 4 annonces s'affichent avec le détail du score
6. L'hôte enchaîne sur la manche suivante
7. Après la manche 5 → **podium**

---

## Sites supportés

- ✅ **AutoScout24** (.fr, .com, .de, .be, .it, .es, .nl)

L'architecture utilise un *adapter pattern* : ajouter un site consiste à créer un fichier dans `apps/server/src/scraping/adapters/`, implémenter l'interface `SiteAdapter`, et l'enregistrer dans `adapters/index.ts`. Aucune autre modif nécessaire.

---

## Scoring

Total /100, décomposé en 4 critères /25 chacun :

- **Prix** : plein score si `≤ budget`, décroissance linéaire au-delà
- **Kilométrage** : plein score si `≤ cible`, décroissance au-delà
- **Année** : plein score si `≥ année min`, décroissance en dessous
- **Puissance** : plein score si `≥ puissance min`, décroissance en dessous

**Valeur manquante → 50% des points** (pénalité partielle, pas un crash). Tous les détails sont visibles dans le récap de manche (dépliant "Détail du score").

---

## Fallback manuel

Si l'extraction échoue (site durci, annonce exotique, timeout) :

- Le joueur voit un message d'erreur clair
- Un formulaire apparaît pour saisir à la main : **prix / année / km / puissance**
- La soumission est marquée `manual: true` dans la fiche
- Le score se calcule normalement
- **La partie continue pour les autres joueurs** : une erreur sur une annonce ne bloque jamais la room

---

## Mode démo

```bash
DEMO_MODE=true npm run dev -w apps/server
```

Dans ce mode, le serveur renvoie des **fixtures prédéfinies** (6 voitures variées : RS3, 308 SW, Série 3, Clio, 911, Duster) au lieu de scraper. Utile pour :
- Développer offline
- Tester le jeu sans dépendre de l'état d'AutoScout24
- Démo pour un cours / pitch

---

## Limites connues (honnêtes)

1. **Scraping ≠ blindé pour toujours.** AutoScout24 utilise DataDome. Playwright avec stealth basique marche aujourd'hui, mais peut durcir. Mitigations déjà en place : retries, fallback manuel, mode démo. Pour du blindé à long terme → brancher un proxy résidentiel (ScraperAPI, Bright Data) via une variable d'env.

2. **Pas d'iframe des annonces.** AS24 envoie `X-Frame-Options: DENY`. On reconstruit nos propres fiches.

3. **Images parfois bloquées** par le Referrer-Policy d'AS24 → résolu par le **proxy image** du serveur (`/api/image`).

4. **Puissance manquante** fréquente. Conversion kW→ch (×1.36) incluse, pénalité 50% si vraiment absent.

5. **État en mémoire.** 1 process Node → une instance. Pour scaler → Redis adapter pour Socket.IO + stockage externe. Pas dans le MVP.

6. **Première extraction ~2-4s** (warm-up navigateur), ensuite ~800 ms-2 s. Acceptable dans un timer 5–10 min.

---

## Architecture des fichiers (résumé)

```
apps/server/src/
├── index.ts                 Bootstrap Express + Socket.IO + wiring des events
├── config.ts                Env vars
├── logger.ts                Pino
├── game/
│   ├── briefs.ts            Générateur de briefs (anti-répétition)
│   ├── briefData.ts         13 catégories, 50+ punchlines
│   └── scoring.ts           Scoring /100 transparent
├── scraping/
│   ├── validators.ts        Allowlist + anti-SSRF
│   ├── browser.ts           Playwright singleton + stealth
│   ├── fetcher.ts           HTTP léger (réservé, non utilisé pour AS24)
│   ├── extractor.ts         Pipeline : validate → Playwright → adapter → merge
│   └── adapters/
│       ├── base.ts          Interface + helpers de parsing
│       ├── autoscout24.ts   JSON-LD → DOM → regex (3 couches)
│       └── index.ts         Registry
├── rooms/
│   ├── Room.ts              Machine à états (LOBBY / ROUND / RECAP / PODIUM)
│   ├── RoomManager.ts       Lifecycle + host migration
│   └── roomCodes.ts         Codes à 5 lettres, pas de collision
├── demo/fixtures.ts         6 annonces démo
└── routes/
    ├── health.ts            GET /api/health
    └── image.ts             GET /api/image?url= (proxy)

apps/web/src/
├── app/
│   ├── page.tsx             Accueil (créer / rejoindre)
│   └── room/[code]/page.tsx Orchestrateur de phases
├── components/
│   ├── Lobby.tsx
│   ├── BriefCard.tsx
│   ├── RoundView.tsx
│   ├── ListingCard.tsx
│   ├── ManualFallback.tsx
│   ├── Timer.tsx
│   ├── Scoreboard.tsx
│   └── Podium.tsx
├── hooks/useGame.ts         Abonnement socket
└── lib/socket.ts            Client + helper d'URL du proxy image
```

---

## Pour aller plus loin

- **Ajouter un 2ème site** → nouvel adapter dans `apps/server/src/scraping/adapters/`
- **Persistance** → Redis adapter pour Socket.IO + un store externe
- **Anti-bot renforcé** → proxy résidentiel via env var dans `browser.ts`
- **Historique des parties** → DB simple (SQLite + Prisma)
- **Rematch sans retourner au menu** → ajouter un event `room:rematch` qui reset les scores
- **Thèmes de briefs customisés** → exposer le tableau `BRIEF_TEMPLATES` dans un JSON éditable

Bon chassage. 🏁
