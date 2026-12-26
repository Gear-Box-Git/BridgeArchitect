import type { AudioBus } from '../contracts.ts';
import { createEngine, pantry, warm, type Engine } from './engine.ts';

/** Everything asked for before the first click is remembered and starts once sound is allowed. */
export function createAudio(): AudioBus {
  let ctx: AudioContext | null = null, engine: Engine | null = null, dead = false;
  let volumes = { master: 1, music: 1, effects: 1 };
  let mood: Parameters<AudioBus['music']>[0] = 'none';
  let weather: Parameters<AudioBus['ambience']>[0] | null = null;
  let beat: number | null = null;
  const hidden = (): boolean => typeof document !== 'undefined' && document.hidden;
  const awake = (): Engine | null => (engine && !hidden() ? engine : null);

  const quietly = (p: Promise<void> | undefined): void => { p?.catch(() => { /* the browser said no; the next click asks again */ }); };
  const settle = (): void => {
    if (!ctx || ctx.state === 'closed') return;
    if (hidden()) quietly(ctx.suspend());
    else if (ctx.state !== 'running') quietly(ctx.resume());
  };

  if (typeof window !== 'undefined' && typeof document !== 'undefined' && 'AudioContext' in window) {
    // render sounds in the gaps between frames, so the first crack never costs a hitch
    const jobs = pantry();
    const soon = 'requestIdleCallback' in window
      ? (f: () => void) => { requestIdleCallback(f, { timeout: 400 }); }
      : (f: () => void) => { setTimeout(f, 40); };
    const next = (): void => {
      const key = jobs.shift();
      if (key === undefined) return;
      if (engine) engine.ready(key); else warm(key);
      soon(next);
    };
    soon(next);
  }

  return {
    unlock() {
      if (dead || typeof window === 'undefined' || typeof document === 'undefined' || !('AudioContext' in window)) return;
      if (!ctx) {
        try {
          ctx = new AudioContext({ latencyHint: 'interactive' });
          engine = createEngine(ctx, Math.floor(Math.random() * 1e9));
        } catch {
          dead = true;   // no sound card: play on in silence
          ctx = null; engine = null;
          return;
        }
        engine.setVolumes(volumes);
        engine.music(mood);
        if (weather) engine.ambience(weather);
        engine.bandTune(beat);
        document.addEventListener('visibilitychange', settle);
        const e = engine, c = ctx;
        setInterval(() => { if (c.state === 'running') e.pump(); }, 25);
      }
      settle();
    },
    setVolumes(v) { volumes = { ...v }; engine?.setVolumes(v); },
    music(m) { mood = m; engine?.music(m); },
    ambience(a) { weather = { ...a }; engine?.ambience(a); },
    bandTune(hz) { beat = hz; engine?.bandTune(hz); },
    strain(level, pan) { awake()?.strain(level, pan); },
    footfall(together, volume) { awake()?.footfall(together, volume); },
    play(name, pan) { awake()?.play(name, pan); },
  };
}
