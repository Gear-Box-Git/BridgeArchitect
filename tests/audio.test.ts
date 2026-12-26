import { afterEach, describe, expect, it, vi } from 'vitest';
import { createAudio } from '../src/audio/audio.ts';
import { rngFrom } from '../src/audio/dsp.ts';
import { CHIME_STEPS, createEngine, pantry, render } from '../src/audio/engine.ts';
import { MARCH_STEPS, compose, marchStep, type Mood } from '../src/audio/score.ts';

const calm = { river: 0, wind: 0, rain: 0, frost: 0, rumble: 0, crowd: 0 };

/** Just enough of an audio context to watch what gets scheduled. */
function fakeContext() {
  const started: { at: number; rate: number; length: number }[] = [];
  const clock = { currentTime: 0 };
  const param = () => ({ value: 0, setValueAtTime() {}, setTargetAtTime() {}, linearRampToValueAtTime() {}, cancelScheduledValues() {} });
  const node = () => ({
    gain: param(), pan: param(), frequency: param(), Q: param(), detune: param(), playbackRate: param(),
    threshold: param(), knee: param(), ratio: param(), attack: param(), release: param(),
    buffer: null as { length: number } | null, connect() {}, disconnect() {}, setPeriodicWave() {}, stop() {},
    start(at: number) { started.push({ at, rate: this.playbackRate.value, length: this.buffer?.length ?? 0 }); },
  });
  const ctx = {
    get currentTime() { return clock.currentTime; }, sampleRate: 8000, destination: node(),
    createGain: node, createStereoPanner: node, createBufferSource: node, createOscillator: node, createBiquadFilter: node,
    createConvolver: node, createDynamicsCompressor: node, createWaveShaper: node, createPeriodicWave: () => ({}),
    createBuffer: (_c: number, length: number, rate: number) => ({ length, duration: length / rate, copyToChannel() {}, getChannelData: () => new Float32Array(length) }),
  };
  return { ctx: ctx as unknown as BaseAudioContext, clock, started };
}
function run(sec: number, each: (e: ReturnType<typeof createEngine>, t: number) => void) {
  const f = fakeContext(), e = createEngine(f.ctx, 3);
  let most = 0;
  for (let t = 0; t < sec; t += 0.025) { f.clock.currentTime = t; each(e, t); e.pump(); most = Math.max(most, e.voices()); }
  return { started: f.started, most, engine: e };
}

describe('without a sound card', () => {
  afterEach(() => { vi.unstubAllGlobals(); });
  const everything = () => {
    const a = createAudio();
    const all = () => {
      a.setVolumes({ master: 1, music: 0.5, effects: 1 }); a.music('build'); a.ambience({ ...calm, river: 1 });
      a.strain(0.9, 0); a.footfall(true, 1); a.bandTune(2); a.play('crack', -1); a.bandTune(null); a.music('none');
    };
    all(); a.unlock(); all(); a.unlock();
  };
  it('does nothing, quietly, in Node', () => { expect(everything).not.toThrow(); });
  it('survives an AudioContext that refuses to start', () => {
    class Broken { constructor() { throw new Error('no device'); } }
    vi.stubGlobal('window', { AudioContext: Broken });
    vi.stubGlobal('document', { hidden: false, addEventListener() {} });
    vi.stubGlobal('AudioContext', Broken);
    expect(everything).not.toThrow();
  });
});

describe('rendered sounds', () => {
  it('are finite, audible, centred and never clip', () => {
    for (const key of pantry()) {
      for (const ch of render(key)) {
        let top = 0, sum = 0;
        for (const x of ch) { top = Math.max(top, Math.abs(x)); sum += x; }
        expect(top, key).toBeGreaterThan(0.3);
        expect(top, key).toBeLessThanOrEqual(0.901);
        expect(Math.abs(sum / ch.length), key).toBeLessThan(0.01);
      }
    }
  });
});

describe('strain', () => {
  const pings = (level: number) => run(6, (e) => e.strain(level, 0)).started;
  it('is silent when nothing is wrong', () => { expect(pings(0.29)).toHaveLength(0); });
  it('pings faster as the piece nears breaking', () => {
    const counts = [0.35, 0.5, 0.65, 0.8, 1].map((v) => pings(v).filter((s) => s.length > 20000).length);
    for (let i = 1; i < counts.length; i++) expect(counts[i]!).toBeGreaterThan(counts[i - 1]!);
    expect(counts[4]! / 6).toBeGreaterThan(8);
  });
  it('climbs a rising scale', () => { expect([...CHIME_STEPS].sort((a, b) => a - b)).toEqual(CHIME_STEPS); });
  it('crackles only near the end', () => {
    const ticks = (v: number) => pings(v).filter((s) => s.length < 5000).length;
    expect(ticks(0.6)).toBe(0);
    expect(ticks(0.98)).toBeGreaterThan(ticks(0.8));
  });
  it('stops when the game stops calling', () => {
    expect(run(6, (e, t) => { if (t < 1) e.strain(1, 0); }).started.every((s) => s.at < 1.8)).toBe(true);
  });
});

describe('the engine', () => {
  it('keeps the march on the beat', () => {
    const { started } = run(8.2, (e, t) => { if (t === 0) e.bandTune(2); });
    for (let k = 0; k < 16; k++) expect(started.some((s) => Math.abs(s.at - (0.03 + k * 0.5)) < 0.001), `beat ${k}`).toBe(true);
  });
  it('caps voices in the worst moment, then lets them all go', () => {
    const { most, engine } = run(12, (e, t) => {
      if (t > 5) { e.music('none'); e.bandTune(null); e.strain(0, 0); return; }
      e.music('festival'); e.strain(1, 0);
      if (t === 0) e.bandTune(3);
      e.play('collapse'); e.play('snap'); e.play('crack'); e.play('splash'); e.footfall(false, 1);
    });
    expect(most).toBeLessThan(100);
    expect(engine.voices()).toBe(0);
  });
});

describe('the score', () => {
  const write = (mood: Mood, seed: number, bars: number) => { const next = compose(mood, rngFrom(seed)); return Array.from({ length: bars }, next); };
  it('is the same for the same seed and different for another', () => {
    expect(write('build', 1, 60)).toEqual(write('build', 1, 60));
    expect(write('build', 1, 60)).not.toEqual(write('build', 2, 60));
  });
  it('stays playable for a long think', () => {
    // 400 bars of build is twenty-five minutes
    for (const mood of ['title', 'build', 'test', 'festival'] as const) for (const bar of write(mood, 9, 400)) {
      expect(bar.notes.length).toBeLessThan(30);
      for (const n of bar.notes) {
        expect(n.midi).toBeGreaterThanOrEqual(33);
        expect(n.midi).toBeLessThanOrEqual(98);
        expect(n.at).toBeLessThan(bar.beats);
        expect(n.vel).toBeGreaterThan(0);
      }
    }
  });
  it('keeps the test music under the chime', () => {
    for (const bar of write('test', 4, 200)) for (const n of bar.notes) expect(n.midi).toBeLessThan(CHIME_STEPS[0]!);
  });
  it('never repeats a stretch of build music', () => {
    const lines = write('build', 5, 400).map((b) => b.notes.filter((n) => n.ins !== 'pad').map((n) => `${n.ins}${n.midi}@${n.at.toFixed(1)}`).join());
    const eights = Array.from({ length: 50 }, (_, i) => lines.slice(i * 8, i * 8 + 8).join('|'));
    expect(new Set(eights).size).toBe(50);
  });
  it('gives every step a tuba and most steps a tune', () => {
    const steps = Array.from({ length: MARCH_STEPS }, (_, i) => marchStep(i));
    expect(steps.every((s) => s.some((n) => n.ins === 'tuba'))).toBe(true);
    expect(steps.filter((s) => s.some((n) => n.ins === 'trumpet')).length).toBeGreaterThan(MARCH_STEPS * 0.8);
  });
});
