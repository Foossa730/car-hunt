import { SUPPORTED_DOMAINS } from '@car-hunt/shared';

export interface ValidatedUrl {
  ok: true;
  url: URL;
  domain: string;
}

export interface InvalidUrl {
  ok: false;
  error: string;
}

/**
 * Strict URL validator.
 * - Must be http/https
 * - Hostname must match an allowlisted domain suffix
 * - Rejects IP literals, localhost, private ranges (basic SSRF defense)
 */
export function validateListingUrl(raw: string): ValidatedUrl | InvalidUrl {
  if (typeof raw !== 'string' || raw.trim().length === 0) {
    return { ok: false, error: 'URL vide' };
  }
  const trimmed = raw.trim();

  let url: URL;
  try {
    url = new URL(trimmed);
  } catch {
    return { ok: false, error: 'URL invalide' };
  }

  if (url.protocol !== 'http:' && url.protocol !== 'https:') {
    return { ok: false, error: 'Seuls http(s) sont autorisés' };
  }

  const host = url.hostname.toLowerCase();

  // Reject IP literals and suspicious hosts
  if (/^(\d{1,3}\.){3}\d{1,3}$/.test(host)) {
    return { ok: false, error: 'Adresse IP refusée' };
  }
  if (host === 'localhost' || host.endsWith('.localhost') || host.endsWith('.internal') || host.endsWith('.local')) {
    return { ok: false, error: 'Hôte non autorisé' };
  }

  const matched = SUPPORTED_DOMAINS.find(d => host === d || host.endsWith('.' + d));
  if (!matched) {
    return {
      ok: false,
      error: `Domaine non supporté. Sites supportés : ${SUPPORTED_DOMAINS.join(', ')}`,
    };
  }

  return { ok: true, url, domain: matched };
}
