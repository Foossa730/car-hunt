import { createServer } from 'node:http';
import express from 'express';
import cors from 'cors';
import { Server } from 'socket.io';
import { z } from 'zod';
import type {
  ClientToServerEvents,
  ServerToClientEvents,
} from '@car-hunt/shared';
import { config } from './config.js';
import { logger } from './logger.js';
import { healthRouter } from './routes/health.js';
import { imageRouter } from './routes/image.js';
import { RoomManager } from './rooms/RoomManager.js';
import { extractListing } from './scraping/extractor.js';
import { getBrowser, closeBrowser } from './scraping/browser.js';

const app = express();
app.use(cors({ origin: config.corsOrigin, credentials: true }));
app.use(express.json({ limit: '32kb' }));
app.use('/api', healthRouter);
app.use('/api', imageRouter);

const httpServer = createServer(app);
const io = new Server<ClientToServerEvents, ServerToClientEvents>(httpServer, {
  cors: { origin: config.corsOrigin, credentials: true },
});

const manager = new RoomManager(io);

// Warm-up Playwright at boot so the first submission isn't slow.
if (!config.demoMode) {
  getBrowser()
    .then(() => logger.info('Playwright ready'))
    .catch(err => logger.error({ err: String(err) }, 'Playwright failed to launch'));
}

// ===== Validation schemas for incoming payloads =====
const createSchema = z.object({
  name: z.string().min(1).max(24),
  roundDurationSec: z.number().int().min(300).max(600),
});
const joinSchema = z.object({
  code: z.string().min(4).max(8),
  name: z.string().min(1).max(24),
});
const urlSchema = z.object({ url: z.string().url().max(1024) });
const manualSchema = z.object({
  sourceUrl: z.string().min(1).max(1024),
  price: z.number().int().min(0).max(10_000_000),
  year: z.number().int().min(1950).max(2030),
  mileage: z.number().int().min(0).max(2_000_000),
  power: z.number().int().min(0).max(3000),
});

io.on('connection', socket => {
  logger.info({ id: socket.id }, 'socket connected');

  socket.on('room:create', async (raw, ack) => {
    const parsed = createSchema.safeParse(raw);
    if (!parsed.success) return ack({ ok: false, error: 'Paramètres invalides' });

    // If this socket already belongs to a room (e.g. StrictMode double-fire in dev),
    // just return the existing room rather than creating a duplicate.
    const existing = manager.getRoomForPlayer(socket.id);
    if (existing) {
      return ack({ ok: true, data: { code: existing.code } });
    }

    const room = manager.createRoom(socket.id, parsed.data.roundDurationSec);
    const add = room.addPlayer(socket.id, parsed.data.name);
    if (!add.ok) return ack({ ok: false, error: add.error });
    await socket.join(room.code);
    manager.bindPlayer(socket.id, room.code);
    ack({ ok: true, data: { code: room.code } });
    room.broadcastState();
  });

  socket.on('room:join', async (raw, ack) => {
    const parsed = joinSchema.safeParse(raw);
    if (!parsed.success) return ack({ ok: false, error: 'Paramètres invalides' });
    const code = parsed.data.code.toUpperCase();

    // Idempotent: if already in this room, just confirm.
    const existing = manager.getRoomForPlayer(socket.id);
    if (existing && existing.code === code) {
      existing.broadcastState();
      return ack({ ok: true, data: { code } });
    }

    const room = manager.getRoom(code);
    if (!room) return ack({ ok: false, error: "Partie introuvable" });
    const add = room.addPlayer(socket.id, parsed.data.name);
    if (!add.ok) return ack({ ok: false, error: add.error });
    await socket.join(code);
    manager.bindPlayer(socket.id, code);
    ack({ ok: true, data: { code } });
    room.broadcastState();
  });

  socket.on('room:leave', () => {
    manager.unbindPlayer(socket.id);
  });

  socket.on('room:start', ack => {
    const room = manager.getRoomForPlayer(socket.id);
    if (!room) return ack({ ok: false, error: 'Pas dans une partie' });
    const res = room.start(socket.id);
    ack(res);
  });

  socket.on('round:submit_url', async (raw, ack) => {
    const parsed = urlSchema.safeParse(raw);
    if (!parsed.success) return ack({ ok: false, error: 'URL invalide' });
    const room = manager.getRoomForPlayer(socket.id);
    if (!room) return ack({ ok: false, error: 'Pas dans une partie' });
    if (!room.canSubmit(socket.id)) return ack({ ok: false, error: 'Pas autorisé à soumettre' });

    ack({ ok: true });
    room.setSubmissionStatus(socket.id, { state: 'extracting', url: parsed.data.url });

    try {
      const result = await extractListing(parsed.data.url);
      // Double-check player is still in this round (might have left, new round started, etc.)
      if (manager.getRoomForPlayer(socket.id) !== room) return;
      const currentStatus = room.getSubmissionStatus(socket.id);
      if (!currentStatus || currentStatus.state === 'done') return;

      if (result.ok) {
        room.applyListing(socket.id, result.listing);
      } else {
        room.setSubmissionStatus(socket.id, {
          state: 'error',
          url: parsed.data.url,
          message: result.error,
          needsManual: result.needsManual === true,
        });
      }
    } catch (err) {
      logger.error({ err: String(err) }, 'unhandled extraction error');
      room.setSubmissionStatus(socket.id, {
        state: 'error',
        url: parsed.data.url,
        message: "Erreur inattendue côté serveur",
        needsManual: true,
      });
    }
  });

  socket.on('round:submit_manual', (raw, ack) => {
    const parsed = manualSchema.safeParse(raw);
    if (!parsed.success) return ack({ ok: false, error: 'Données invalides' });
    const room = manager.getRoomForPlayer(socket.id);
    if (!room) return ack({ ok: false, error: 'Pas dans une partie' });
    if (!room.canSubmit(socket.id)) return ack({ ok: false, error: 'Pas autorisé' });

    let domain = 'manual';
    try {
      domain = new URL(parsed.data.sourceUrl).hostname;
    } catch {/* keep 'manual' */}

    room.applyListing(socket.id, {
      sourceUrl: parsed.data.sourceUrl,
      domain,
      title: 'Saisie manuelle',
      price: parsed.data.price,
      mileage: parsed.data.mileage,
      year: parsed.data.year,
      power: parsed.data.power,
      fuel: 'unknown',
      gearbox: 'unknown',
      brand: null,
      model: null,
      version: null,
      color: null,
      displacement: null,
      doors: null,
      seats: null,
      owners: null,
      co2: null,
      consumption: null,
      location: null,
      sellerType: 'unknown',
      imageUrl: null,
      images: [],
      manual: true,
      extractionMethod: 'manual',
    });
    ack({ ok: true });
  });

  socket.on('round:next', ack => {
    const room = manager.getRoomForPlayer(socket.id);
    if (!room) return ack({ ok: false, error: 'Pas dans une partie' });
    ack(room.nextRound(socket.id));
  });

  socket.on('room:rematch', ack => {
    const room = manager.getRoomForPlayer(socket.id);
    if (!room) return ack({ ok: false, error: 'Pas dans une partie' });
    ack(room.rematch(socket.id));
  });

  socket.on('disconnect', () => {
    logger.info({ id: socket.id }, 'socket disconnected');
    manager.unbindPlayer(socket.id);
  });
});

httpServer.listen(config.port, () => {
  logger.info(`Server listening on :${config.port} (demoMode=${config.demoMode})`);
});

async function shutdown(): Promise<void> {
  logger.info('Shutting down…');
  io.close();
  await closeBrowser().catch(() => {});
  httpServer.close(() => process.exit(0));
}

process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
