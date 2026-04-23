import 'dotenv/config';

export const config = {
  port: Number(process.env.PORT ?? 4000),
  corsOrigin: process.env.CORS_ORIGIN ?? 'http://localhost:3000',
  demoMode: process.env.DEMO_MODE === 'true',
  scrapeTimeoutMs: Number(process.env.SCRAPE_TIMEOUT_MS ?? 15000),
  playwrightHeadless: process.env.PLAYWRIGHT_HEADLESS !== 'false',
} as const;
