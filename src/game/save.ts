import type { Settings, Stamps } from '../contracts.ts';
import type { Run } from './campaign.ts';

export interface Save {
  version: 1;
  settings: Settings;
  stamps: Record<string, Stamps>;
  lightest: Record<string, number>;
  /** gorges opened so far, counted from the first */
  open: number;
  run: Run | null;
  daily: Record<string, number>;
  seen: string[];
}
const KEY = 'bridge-architect';
export const fresh = (): Save => ({
  version: 1,
  settings: { master: 0.8, music: 0.6, effects: 0.9, quality: 'high', shake: true, captions: false, bigText: false },
  stamps: {}, lightest: {}, open: 1, run: null, daily: {}, seen: [],
});
export function load(): Save {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return fresh();
    const s = JSON.parse(raw) as Partial<Save>, f = fresh();
    if (s.version !== 1) return f;
    return { ...f, ...s, settings: { ...f.settings, ...s.settings } };
  } catch { return fresh(); }
}
export function store(s: Save): void {
  try { localStorage.setItem(KEY, JSON.stringify(s)); } catch { /* private window: play on without saving */ }
}
