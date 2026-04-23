import { request } from 'undici';
import { config } from '../config.js';

const USER_AGENT =
  'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36';

/**
 * Lightweight fetch for pages that don't need JS rendering.
 * Kept available for adapters that might want it; the main path (AutoScout24)
 * uses Playwright because the page is heavily JS-driven and DataDome-protected.
 */
export async function fetchHtml(url: string): Promise<string> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), config.scrapeTimeoutMs);
  try {
    const res = await request(url, {
      method: 'GET',
      headers: {
        'user-agent': USER_AGENT,
        accept: 'text/html,application/xhtml+xml',
        'accept-language': 'fr-FR,fr;q=0.9,en;q=0.8',
      },
      signal: controller.signal,
      maxRedirections: 5,
    });
    if (res.statusCode < 200 || res.statusCode >= 300) {
      throw new Error(`HTTP ${res.statusCode}`);
    }
    return await res.body.text();
  } finally {
    clearTimeout(timer);
  }
}
