import type { Settings, Stamps } from '../contracts.ts';
import type { Job } from './campaign.ts';

export interface Save {
  version: 2;
  settings: Settings;
  stamps: Record<string, Stamps>;
  lightest: Record<string, number>;
  /** the drawings for every gap worked on alone */
  jobs: Record<string, Job>;
  /** the gap worked on last, for the Continue button */
  last: string | null;
  daily: Record<string, number>;
}
const KEY = 'bridge-architect';
export const fresh = (): Save => ({
  version: 2,
  settings: { master: 0.8, music: 0.6, effects: 0.9, quality: 'high', shake: true, captions: false, bigText: false },
  stamps: {}, lightest: {}, jobs: {}, last: null, daily: {},
});
export function read(raw: string | null): Save {
  const f = fresh();
  try {
    if (!raw) return f;
    const s = JSON.parse(raw) as { version?: number; settings?: Partial<Settings> } & Partial<Omit<Save, 'version' | 'settings'>>, settings = { ...f.settings, ...s.settings };
    // version 1 was a different game on different gaps: its bridges and stamps mean nothing here, its settings do
    if (s.version !== 2) return { ...f, settings };
    return { ...f, ...s, version: 2, settings };
  } catch { return f; }
}
export function load(): Save { try { return read(localStorage.getItem(KEY)); } catch { return fresh(); } }
export function store(s: Save): void {
  try { localStorage.setItem(KEY, JSON.stringify(s)); } catch { /* private window: play on without saving */ }
}
