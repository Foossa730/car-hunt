import { autoscout24Adapter } from './autoscout24.js';
import type { SiteAdapter } from './base.js';

export const adapters: SiteAdapter[] = [autoscout24Adapter];

export function findAdapter(url: URL): SiteAdapter | null {
  return adapters.find(a => a.matches(url)) ?? null;
}
