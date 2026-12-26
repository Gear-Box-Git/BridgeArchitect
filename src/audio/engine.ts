import type { AudioBus, SoundName } from '../contracts.ts';
import { BEDS, BED_NAMES, type BedName } from './beds.ts';
import { SR, between, blank, clamp, finish, hiss, hz, ring, rngFrom, slide, type Rng, type Take } from './dsp.ts';
import { EFFECTS } from './effects.ts';
import { bassDrum, celesta, chime, cymbal, horn, marimba, pizzicato, snare, trumpet, tuba } from './instruments.ts';
import { compose, marchStep, type Composer, type Instrument, type Mood, type Note } from './score.ts';

// ---------------------------------------------------------------- recipes: every buffer by name
/** D major pentatonic, so a chime over the music warns without sounding like a mistake. */
export const CHIME_STEPS = [74, 76, 78, 81, 83, 86, 88, 90, 93, 95, 98, 100];
/** Pitched instruments are rendered every third semitone and bent the rest of the way. */
const GRID = 3;
const PITCHED: Partial<Record<Instrument, (m: number) => Take>> = {
  celesta, marimba, pizzicato, trumpet: (m) => trumpet(m, 1.1), tuba, horn: (m) => horn(m, 2), pah: (m) => horn(m, 0.2),
};
const HITS: Partial<Record<Instrument, () => Take>> = { snare: () => snare(rngFrom(8)), drum: bassDrum, cymbal };

function boots(together: boolean, r: Rng): Take {
  const out = blank(together ? 0.4 : 0.62), count = together ? 5 : 9;
  for (let i = 0; i < count; i++) {
    const at = together ? r() * 0.009 : i === 0 ? 0 : r() * 0.44, a = together ? 0.5 : between(r, 0.3, 0.8);
    slide(out, at, together ? 135 : 180, together ? 66 : 105, 0.018, a, together ? 0.22 : 0.08);
    hiss(out, r, { at, t60: 0.045, amp: a * 0.6, f: between(r, 900, 1700), q: 0.7 });
    ring(out, at, between(r, 360, 480), a * 0.22, 0.07);
  }
  return finish([out]);
}
function tick(r: Rng): Take {
  const out = blank(0.06), f = between(r, 3800, 6800);
  hiss(out, r, { t60: 0.007, amp: 0.8, f: 6000, q: 0.7, attack: 0.0001 });
  ring(out, 0, f, 0.5, 0.025); ring(out, 0, f * 1.63, 0.25, 0.015);
  return finish([out], 0.9, 0.005);
}
const TICKS = 6, BOOTS = 4;

export function render(key: string): Take {
  const [kind, name, n] = key.split(':') as [string, string, string];
  const r = rngFrom(Array.from(key).reduce((h, c) => Math.imul(h ^ c.charCodeAt(0), 16777619), 2166136261));
  if (kind === 'fx') return EFFECTS[name as SoundName].make(r);
  if (kind === 'bed') return BEDS[name as BedName].make();
  if (kind === 'chime') return chime(Number(n));
  if (kind === 'tick') return tick(r);
  if (kind === 'boots') return boots(name === 'together', r);
  const ins = name as Instrument;
  return PITCHED[ins]?.(Number(n)) ?? HITS[ins]?.() ?? [blank(0.01)];
}
/** Everything worth having ready, most urgent first. */
export function pantry(): string[] {
  const keys: string[] = ['click', 'hover', 'place', 'remove', 'deny'].map((n) => `fx:${n}:0`);
  for (const m of CHIME_STEPS) keys.push(`chime:strain:${m}`);
  for (let i = 0; i < TICKS; i++) keys.push(`tick:strain:${i}`);
  for (const [name, e] of Object.entries(EFFECTS)) for (let i = 0; i < e.takes; i++) keys.push(`fx:${name}:${i}`);
  const span = (ins: Instrument, lo: number, hi: number): void => { for (let m = Math.round(lo / GRID) * GRID; m <= hi + 1; m += GRID) keys.push(`note:${ins}:${m}`); };
  span('celesta', 57, 96); span('marimba', 45, 78); span('pizzicato', 36, 62);
  for (const b of BED_NAMES) keys.push(`bed:${b}:0`);
  for (let i = 0; i < BOOTS; i++) keys.push(`boots:together:${i}`, `boots:loose:${i}`);
  span('tuba', 33, 46); span('trumpet', 60, 84); span('pah', 66, 74); span('horn', 57, 75);
  keys.push('note:snare:60', 'note:drum:60', 'note:cymbal:60');
  return [...new Set(keys)];
}

/** Rendered sounds waiting to become audio buffers; shared, so warming up can start before the first click. */
const shelf = new Map<string, Take>();
export function warm(key: string): void { if (!shelf.has(key)) shelf.set(key, render(key)); }

// ---------------------------------------------------------------- the desk
const LEVEL = { effects: 1, strain: 1, music: 0.62, band: 0.42, beds: 0.75 };
/** Undoes the make-up gain the Web Audio compressor adds for the settings below. */
const MAKEUP = 1;
const MAX_VOICES = 60;
const CROSSFADE = 0.42;     // time constant: about 1.5 s until the old mood is gone
const STALE = 0.6;          // strain() not called for this long means nothing is being tested

interface Voice { nodes: AudioNode[]; sources: AudioScheduledSourceNode[]; gain: GainNode; start: number; end: number; rank: number; name: string }
interface Player { mood: Mood; out: GainNode; write: Composer; next: number; queue: { when: number; beat: number; note: Note }[]; leaving: number | null }

export interface Engine extends Omit<AudioBus, 'unlock'> {
  /** runs the schedulers; call every 25 ms or so */
  pump(): void;
  voices(): number;
  /** makes a sound's buffer now, so playing it later is instant */
  ready(key: string): void;
  dispose(): void;
}

function room(ctx: BaseAudioContext): AudioBuffer {
  const r = rngFrom(77), n = Math.round(ctx.sampleRate * 1.9), buf = ctx.createBuffer(2, n, ctx.sampleRate);
  for (let c = 0; c < 2; c++) {
    const d = buf.getChannelData(c);
    let low = 0;
    for (let i = 0; i < n; i++) {
      const t = i / ctx.sampleRate;
      // the tail gets duller as it dies, like a small valley rather than a cathedral
      low += (r() * 2 - 1 - low) * (0.12 + 0.6 * Math.exp(-t * 5));
      d[i] = low * Math.exp(-t * 3.9) * Math.min(1, t / 0.012);
    }
  }
  return buf;
}

export function createEngine(ctx: BaseAudioContext, seed = 1): Engine {
  const r = rngFrom(seed);
  const gain = (v: number, ...to: AudioNode[]): GainNode => {
    const g = ctx.createGain();
    g.gain.value = v;
    for (const t of to) g.connect(t);
    return g;
  };

  // everything -> compressor -> soft ceiling -> master volume
  const master = gain(1, ctx.destination);
  const ceiling = ctx.createWaveShaper(), curve = new Float32Array(4097);
  for (let i = 0; i < curve.length; i++) {
    const x = (i / 2048 - 1) * 4, a = Math.abs(x);
    curve[i] = Math.sign(x) * (a < 0.7 ? a : 0.7 + 0.25 * Math.tanh((a - 0.7) / 0.25));
  }
  ceiling.curve = curve;
  ceiling.connect(master);
  const press = ctx.createDynamicsCompressor();
  press.threshold.value = -12; press.knee.value = 8; press.ratio.value = 10; press.attack.value = 0.003; press.release.value = 0.18;
  // the curve spans -4..4, and the compressor adds make-up gain that is taken off again here
  press.connect(gain(0.25 * MAKEUP, ceiling));
  const verb = ctx.createConvolver();
  verb.buffer = room(ctx);
  verb.connect(press);

  const fx = gain(LEVEL.effects, press), fxRoom = gain(LEVEL.effects, verb);
  const strainBus = gain(LEVEL.strain, press); strainBus.connect(gain(0.22, verb));
  const bedBus = gain(LEVEL.beds, press);
  const musicBus = gain(LEVEL.music, press); musicBus.connect(gain(0.34, verb));
  const duck = gain(1, musicBus);
  const bandVolume = gain(LEVEL.band, press); bandVolume.connect(gain(0.16, verb));
  const bandBus = gain(1, bandVolume);
  const chimePan = ctx.createStereoPanner(); chimePan.connect(strainBus);

  const aims = new Map<AudioParam, number>();
  /** Glides a value, and leaves the timeline alone when nothing has changed. */
  const aim = (p: AudioParam, v: number, tc: number): void => {
    const old = aims.get(p);
    if (old !== undefined && Math.abs(old - v) < 0.004 && (v !== 0 || old === 0)) return;
    aims.set(p, v);
    p.setTargetAtTime(v, ctx.currentTime, tc);
  };

  // ---- buffers ----
  const buffers = new Map<string, AudioBuffer>();
  const buffer = (key: string): AudioBuffer => {
    let b = buffers.get(key);
    if (!b) {
      warm(key);
      const take = shelf.get(key)!;
      b = ctx.createBuffer(take.length, take[0]!.length, SR);
      take.forEach((ch, i) => b!.copyToChannel(ch, i));
      buffers.set(key, b);
      shelf.delete(key);
    }
    return b;
  };

  // ---- voices ----
  let live: Voice[] = [];
  const free = (v: Voice): void => { for (const n of v.nodes) n.disconnect(); };
  const cut = (v: Voice, at: number, tc = 0.012): void => {
    v.gain.gain.cancelScheduledValues(at);
    v.gain.gain.setTargetAtTime(0, at, tc);
    for (const s of v.sources) s.stop(Math.max(at, v.start) + tc * 7);
    v.end = Math.min(v.end, Math.max(at, v.start) + tc * 7);
  };
  /** Makes room for one more; false when only more important sounds are playing. */
  const admit = (rank: number): boolean => {
    if (live.length < MAX_VOICES) return true;
    let worst: Voice | null = null;
    for (const v of live) if (v.rank <= rank && (!worst || v.rank < worst.rank || (v.rank === worst.rank && v.end < worst.end))) worst = v;
    if (!worst) return false;
    cut(worst, ctx.currentTime);
    live.splice(live.indexOf(worst), 1);
    leaving.push(worst);
    return true;
  };
  const leaving: Voice[] = [];

  interface Play { to: AudioNode; at?: number; gain: number; pan?: number; rate?: number; send?: number; len?: number; rank?: number; name?: string }
  const start = (key: string, o: Play): void => {
    if (!admit(o.rank ?? 1)) return;
    const at = Math.max(ctx.currentTime, o.at ?? 0), src = ctx.createBufferSource(), g = gain(o.gain);
    src.buffer = buffer(key);
    src.playbackRate.value = o.rate ?? 1;
    src.connect(g);
    const nodes: AudioNode[] = [src, g];
    let last: AudioNode = g;
    if (o.pan) {
      const p = ctx.createStereoPanner();
      p.pan.value = clamp(o.pan, -1, 1);
      g.connect(p); nodes.push(p); last = p;
    }
    last.connect(o.to);
    if (o.send) { const s = gain(o.send, fxRoom); last.connect(s); nodes.push(s); }
    let end = at + src.buffer.duration / (o.rate ?? 1);
    if (o.len !== undefined && at + o.len + 0.1 < end) {
      g.gain.setValueAtTime(o.gain, at + o.len);
      g.gain.setTargetAtTime(0, at + o.len, 0.022);
      end = at + o.len + 0.16;
    }
    src.start(at);
    src.stop(end);
    live.push({ nodes, sources: [src], gain: g, start: at, end, rank: o.rank ?? 1, name: o.name ?? key });
  };

  const padWave = ctx.createPeriodicWave(new Float32Array(9), new Float32Array([0, 1, 0.32, 0.2, 0.09, 0.07, 0.03, 0.025, 0.012]));
  const pad = (to: AudioNode, midi: number, at: number, len: number, vel: number, pan: number): void => {
    if (!admit(1)) return;
    const g = gain(0), p = ctx.createStereoPanner(), sources: OscillatorNode[] = [];
    p.pan.value = pan;
    g.connect(p); p.connect(to);
    const rise = Math.min(1.1, len * 0.4), end = at + len + 2.2;
    g.gain.setValueAtTime(0, at);
    g.gain.linearRampToValueAtTime(vel * 0.1, at + rise);
    g.gain.setTargetAtTime(0, at + len, 0.42);
    for (const cents of [-4, 5]) {
      const o = ctx.createOscillator();
      o.setPeriodicWave(padWave);
      o.frequency.value = hz(midi);
      o.detune.value = cents;
      o.connect(g); o.start(at); o.stop(end);
      sources.push(o);
    }
    live.push({ nodes: [...sources, g, p], sources, gain: g, start: at, end, rank: 1, name: 'pad' });
  };

  const TRIM: Record<Instrument, number> = { celesta: 0.5, marimba: 0.62, pizzicato: 0.62, pad: 1, horn: 0.32, trumpet: 0.6, tuba: 0.5, pah: 0.45, snare: 0.42, drum: 0.5, cymbal: 0.4 };
  const note = (to: AudioNode, n: Note, at: number, beat: number): void => {
    if (n.ins === 'pad') { pad(to, n.midi, at, n.len * beat, n.vel, n.pan ?? 0); return; }
    const pitched = PITCHED[n.ins] !== undefined, base = pitched ? Math.round(n.midi / GRID) * GRID : 60;
    const blown = n.ins === 'trumpet' || n.ins === 'horn' || n.ins === 'tuba';
    start(`note:${n.ins}:${base}`, {
      to, at, gain: n.vel * TRIM[n.ins], pan: n.pan, rate: pitched ? 2 ** ((n.midi - base) / 12) : between(r, 0.97, 1.03),
      len: blown ? n.len * beat : undefined, rank: 1,
    });
  };

  // ---- named sounds ----
  const lastAt = new Map<string, number>(), lastTake = new Map<string, number>();
  const choose = (name: string, count: number): number => {
    let i = Math.floor(r() * count);
    if (count > 1 && i === lastTake.get(name)) i = (i + 1) % count;
    lastTake.set(name, i);
    return i;
  };
  const play = (name: SoundName, pan = 0): void => {
    const e = EFFECTS[name], now = ctx.currentTime;
    if (now - (lastAt.get(name) ?? -1) < 0.035) return;
    // many cracks in one moment are one event: later ones step back instead of piling up
    const same = live.filter((v) => v.name === name && v.end > now);
    if (same.length >= 6) return;
    lastAt.set(name, now);
    start(`fx:${name}:${choose(name, e.takes)}`, {
      to: fx, gain: e.gain * between(r, 0.92, 1) * 0.86 ** same.length, pan, send: e.room,
      rate: e.takes > 1 ? 2 ** (between(r, -0.45, 0.45) / 12) : 1, rank: name === 'hover' ? 1 : 3, name,
    });
  };

  // ---- strain ----
  const strain = { level: 0, pan: 0, heard: -9, ping: -9, tick: -9, count: 0 };
  const strainNow = (now: number): number => (now - strain.heard > STALE ? 0 : strain.level);
  const pumpStrain = (now: number): void => {
    const level = strainNow(now);
    if (level < 0.3) return;
    const u = clamp((level - 0.3) / 0.7, 0, 1), gap = 1 / (1.15 * (10 / 1.15) ** u);
    if (strain.ping + gap < now + 0.05) {
      const at = Math.max(now, strain.ping + gap), critical = u > 0.86;
      const midi = CHIME_STEPS[Math.round(u * (CHIME_STEPS.length - 1))]!;
      const sour = critical && strain.count % 2 === 1 ? 1 : 0;   // a half-step rub that says "now"
      start(`chime:strain:${midi}`, {
        to: chimePan, at, gain: (0.13 + 0.42 * u ** 1.3) * (strain.count % 2 ? 0.85 : 1) * Math.min(1, (level - 0.3) / 0.04 + 0.35),
        rate: 2 ** ((sour + between(r, -0.06, 0.06)) / 12), rank: 4, name: 'chime',
      });
      strain.ping = at;
      strain.count++;
    }
    if (level > 0.72) {
      const k = (level - 0.72) / 0.28, rate = 3 + 26 * k ** 1.5;
      if (strain.tick < now) strain.tick = now;
      while (strain.tick < now + 0.05) {
        start(`tick:strain:${choose('tick', TICKS)}`, { to: chimePan, at: strain.tick, gain: (0.08 + 0.3 * k) * between(r, 0.35, 1), rate: between(r, 0.8, 1.25), rank: 2, name: 'tick' });
        strain.tick += Math.max(0.008, -Math.log(1 - r() * 0.98) / rate);
      }
    }
  };

  // ---- the band ----
  const band = { hz: null as number | null, step: 0, next: 0, loose: -9 };
  const pumpBand = (now: number): void => {
    if (band.hz === null) return;
    const beat = 1 / band.hz;
    if (band.next < now - beat) band.next = now;   // came back from a long pause
    while (band.next < now + 0.12) {
      const wobble = now - band.loose < 1.5 ? 0.035 : 0;
      for (const n of marchStep(band.step)) note(bandBus, n, band.next + n.at * beat + wobble * r(), beat);
      band.step++;
      band.next += beat;
    }
  };

  // ---- the score ----
  let players: Player[] = [], mood: Mood | 'none' = 'none';
  let builder: Composer | null = null;   // carries on where it left off each morning
  const pumpMusic = (now: number): void => {
    for (const p of players) {
      if (p.leaving === null) {
        if (p.next < now - 0.3) { p.next = now + 0.05; p.queue = []; }
        while (p.next < now + 0.5) {
          const bar = p.write(), beat = 60 / bar.bpm;
          for (const n of bar.notes) p.queue.push({ when: p.next + n.at * beat, beat, note: n });
          p.next += bar.beats * beat;
        }
      }
      p.queue = p.queue.filter((q) => {
        if (q.when > now + 0.3) return true;
        if (q.when > now - 0.08) note(p.out, q.note, q.when, q.beat);
        return false;
      });
    }
    players = players.filter((p) => {
      if (p.leaving === null || now - p.leaving < 2.6) return true;
      p.out.disconnect();
      aims.delete(p.out.gain);
      return false;
    });
  };

  // ---- beds ----
  const beds = new Map<BedName, { gain: GainNode; low: BiquadFilterNode }>();
  let weather: Record<BedName, number> = { river: 0, wind: 0, rain: 0, frost: 0, rumble: 0, crowd: 0 };
  const pumpBeds = (): void => {
    let started = false;
    for (const name of BED_NAMES) {
      const v = clamp(weather[name], 0, 1), bed = BEDS[name];
      let b = beds.get(name);
      if (!b) {
        if (v < 0.005 || started) continue;   // one new bed per pump: making one takes a moment
        started = true;
        const low = ctx.createBiquadFilter(), g = gain(0, bedBus), buf = buffer(`bed:${name}:0`);
        low.type = 'lowpass'; low.Q.value = 0.3; low.frequency.value = bed.dark;
        low.connect(g);
        // the same loop from two places, one per ear, is wide and never lines up with itself
        for (const side of [-0.7, 0.7]) {
          const s = ctx.createBufferSource(), p = ctx.createStereoPanner();
          s.buffer = buf; s.loop = true; p.pan.value = side;
          s.connect(p); p.connect(low);
          s.start(ctx.currentTime, side > 0 ? buf.duration * 0.43 : 0);
        }
        b = { gain: g, low };
        beds.set(name, b);
      }
      aim(b.gain.gain, bed.gain * v ** 1.4, 0.35);
      aim(b.low.frequency, bed.dark * (bed.light / bed.dark) ** v, 0.35);
    }
  };

  const pump = (): void => {
    const now = ctx.currentTime;
    for (const list of [live, leaving]) for (const v of list) if (v.end + 0.05 < now) free(v);
    live = live.filter((v) => v.end + 0.05 >= now);
    for (let i = leaving.length - 1; i >= 0; i--) if (leaving[i]!.end + 0.05 < now) leaving.splice(i, 1);
    const u = clamp((strainNow(now) - 0.3) / 0.7, 0, 1);
    aim(duck.gain, (1 - 0.65 * u) * (band.hz === null ? 1 : 0.1), 0.18);
    aim(bandBus.gain, band.hz === null ? 0 : 1 - 0.4 * u, band.hz === null ? 0.06 : 0.12);
    pumpStrain(now);
    pumpBand(now);
    pumpMusic(now);
    pumpBeds();
  };

  return {
    pump, play,
    ready: (key) => { buffer(key); },
    voices: () => live.length + leaving.length,
    setVolumes(v) {
      // squared, so that half way along the slider sounds half as loud
      const m = clamp(v.master, 0, 1) ** 2, mu = clamp(v.music, 0, 1) ** 2, e = clamp(v.effects, 0, 1) ** 2;
      aim(master.gain, m, 0.03);
      aim(musicBus.gain, LEVEL.music * mu, 0.03);
      aim(bandVolume.gain, LEVEL.band * mu, 0.03);
      for (const g of [fx, fxRoom]) aim(g.gain, LEVEL.effects * e, 0.03);
      aim(strainBus.gain, LEVEL.strain * e, 0.03);
      aim(bedBus.gain, LEVEL.beds * e, 0.03);
    },
    music(next) {
      if (next === mood) return;
      mood = next;
      const now = ctx.currentTime;
      for (const p of players) if (p.leaving === null) { p.leaving = now; aim(p.out.gain, 0, CROSSFADE); }
      if (next === 'none') return;
      const write = next === 'build' ? (builder ??= compose('build', rngFrom(seed + 5))) : compose(next, rngFrom(seed + 9));
      const out = gain(0, duck);
      aim(out.gain, 1, CROSSFADE);
      players.push({ mood: next, out, write, next: now + 0.12, queue: [], leaving: null });
    },
    ambience(a) { weather = { ...a }; },
    strain(level, pan) {
      strain.level = Number.isFinite(level) ? level : 0;
      strain.heard = ctx.currentTime;
      if (Number.isFinite(pan)) aim(chimePan.pan, clamp(pan, -1, 1) * 0.8, 0.05);
    },
    footfall(together, volume) {
      const now = ctx.currentTime;
      if (now - (lastAt.get('boots') ?? -1) < 0.03) return;
      lastAt.set('boots', now);
      if (together && band.hz !== null) {
        // lean the tune towards the boots, so the two never drift apart
        const beat = 1 / band.hz, off = ((now - band.next) % beat + beat) % beat;
        band.next += (off > beat / 2 ? off - beat : off) * 0.25;
      }
      if (!together) band.loose = now;
      const kind = together ? 'together' : 'loose';
      start(`boots:${kind}:${choose(kind, BOOTS)}`, { to: fx, gain: clamp(volume, 0, 1) * (together ? 0.6 : 0.34), send: 0.1, rate: between(r, 0.96, 1.04), rank: 2, name: 'boots' });
    },
    bandTune(beatHz) {
      const next = beatHz !== null && beatHz > 0.2 && beatHz < 12 ? beatHz : null;
      if (next !== null && band.hz === null) { band.step = 0; band.next = ctx.currentTime + 0.03; band.loose = -9; }
      band.hz = next;
    },
    dispose() {
      for (const v of [...live, ...leaving]) free(v);
      live = [];
      master.disconnect();
    },
  };
}
