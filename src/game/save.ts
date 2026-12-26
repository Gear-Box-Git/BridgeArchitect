import type { Settings, Stamps } from '../contracts.ts';
import type { Run } from './campaign.ts';

export interface Save {
  version: 1;
  settings: Settings;
  stamps: Record<string, Stamps>;
  lightest: Record<string, number>;
  /** gorges opened so far, counted from the first */
  open: number;
  /** the solo bridge worked on last, for the Continue button */
  run: Run | null;
  /** one unfinished solo bridge per gorge */
  runs: Record<string, Run>;
  daily: Record<string, number>;
  seen: string[];
}
const KEY = 'bridge-architect';
export const fresh = (): Save => ({
  version: 1,
  settings: { master: 0.8, music: 0.6, effects: 0.9, quality: 'high', shake: true, captions: false, bigText: false },
  stamps: {}, lightest: {}, open: 1, run: null, runs: {}, daily: {}, seen: [],
});
export function load(): Save {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return fresh();
    const s = JSON.parse(raw) as Partial<Save>, f = fresh();
    if (s.version !== 1) return f;
    const runs = { ...s.runs };
    if (s.run && !runs[s.run.levelId]) runs[s.run.levelId] = s.run;
    // Continue and the map must open the same object, not two copies
    return { ...f, ...s, runs, run: s.run ? runs[s.run.levelId] : null, settings: { ...f.settings, ...s.settings } };
  } catch { return fresh(); }
}
export function store(s: Save): void {
  try { localStorage.setItem(KEY, JSON.stringify(s)); } catch { /* private window: play on without saving */ }
}
