import { Router } from 'express';
import { request } from 'undici';
import { validateListingUrl } from '../scraping/validators.js';
import { logger } from '../logger.js';

export const imageRouter = Router();

/**
 * GET /api/image?url=...
 * Proxies remote listing images so the browser can display them
 * without being blocked by hotlink protection / Referrer-Policy.
 */
imageRouter.get('/image', async (req, res) => {
  const raw = String(req.query.url ?? '');
  if (!raw) {
    res.status(400).send('missing url');
    return;
  }

  // Accept any image whose host matches a supported listing domain OR is a known CDN.
  // For safety we require the host to contain 'autoscout24' or 'cdn'.
  let parsed: URL;
  try {
    parsed = new URL(raw);
  } catch {
    res.status(400).send('invalid url');
    return;
  }
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    res.status(400).send('bad protocol');
    return;
  }
  const host = parsed.hostname.toLowerCase();
  const allowed = host.includes('autoscout24') || host.includes('cdn') || host.includes('unsplash');
  // Also allow if the same URL passes our listing validator (some CDNs share the main domain).
  const v = validateListingUrl(raw);
  if (!allowed && !('ok' in v && v.ok)) {
    res.status(403).send('host not allowed');
    return;
  }

  try {
    const upstream = await request(parsed.toString(), {
      headers: {
        'user-agent':
          'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36',
        accept: 'image/*',
      },
      maxRedirections: 3,
    });
    if (upstream.statusCode < 200 || upstream.statusCode >= 300) {
      res.status(upstream.statusCode).send('upstream error');
      return;
    }
    const ct = upstream.headers['content-type'];
    if (typeof ct === 'string') res.setHeader('content-type', ct);
    res.setHeader('cache-control', 'public, max-age=3600');
    upstream.body.pipe(res);
  } catch (err) {
    logger.warn({ err: String(err) }, 'image proxy failed');
    res.status(502).send('upstream failed');
  }
});
