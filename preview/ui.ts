/** Every screen with made-up state: /preview/ui.html?case=build&big=1. Actions are logged and change the mock where that is easy. */
import { createUI } from '../src/ui/ui.ts';
import type { BuildView, Screen, TestView, UIActions, UIState } from '../src/contracts.ts';
import { PIECES } from '../src/sim/types.ts';

const q = new URLSearchParams(location.search), name = q.get('case') ?? 'title';
const none = { stood: false, light: false, handsOff: false }, all = { stood: true, light: true, handsOff: true };
const build: BuildView = {
  gorge: 'Potters’ Gap', day: 1, days: 12, title: 'Build', tomorrow: 'weight', tomorrowName: 'a loaded cart', tomorrowHint: 'Two tonnes stop right in the middle. Close the arch so it can push back.',
  passed: [], waiting: ['band', 'flood', 'wind', 'frost', 'quake'], clay: 21.4, clayMax: 40, light: 34,
  tray: PIECES.map((kind, i) => ({ kind, left: [6, 5, 8, 2, 4, 0][i], total: 10, why: ['Carries feet and wheels. Needs something under it.', 'Strong when squeezed. The heavier the load, the tighter it sits.', 'Holds the deck up off the arch, or off the river bed.', 'Pulls the deck up from the mast. It cannot push.', 'Stops the bridge swaying. Too thin to carry weight.', 'Lets the ends move in frost and quakes.'][i] })),
  selected: 'arch', tool: 'place', hasFrame: true, shape: 'low', sway: null, notReady: 'Two gaps in the arch are still open.', advice: null, missing: 0,
  canUndo: true, canRedo: false, tutorial: 'Pick arch block, then click a glowing space on the frame', tip: null, player: null, allPassed: false,
};
const test: TestView = {
  day: 4, days: 12, kind: 'weight', name: 'The cheese cart', status: '2 tonnes, halfway across', clay: 31, clayMax: 40, progress: 0.5, holdFor: null, band: null, canShout: false,
  holding: [{ text: 'You are holding this block', x: innerWidth * 0.52, y: innerHeight * 0.455 }], worst: { name: 'Top block', use: 0.86 }, fast: false, paused: false, poles: 1, tutorial: null, failed: null,
};
const base: UIState = {
  screen: 'title', mode: 'solo', settings: { master: 0.8, music: 0.6, effects: 0.9, quality: 'high', shake: true, captions: false, bigText: q.has('big') },
  gorges: [['potters', 'Potters’ Gap', 'A short, calm gap by the kilns.', all, 31.4], ['wide', 'Long Water', 'Too wide for one arch without help.', { ...none, stood: true }, 38], ['windy', 'Whistling Gorge', 'The wind never quite stops here.', none, null], ['ledge', 'Crumble Ledge', 'The far cliff can only hold so much.', none, null], ['thaw', 'Thaw Creek', 'It freezes and melts every single day.', none, null], ['creep', 'Restless Gap', 'The far side creeps away a little every night.', none, null]]
    .map(([id, n, rule, stamps, lightest], i) => ({ id, name: n, rule, stamps, lightest, unlocked: i < 3 }) as UIState['gorges'][number]),
  hasSave: true, saveLabel: 'Long Water, day 4', dailyLabel: 'Today: nine bays, no frame, strong wind', dailyBest: 33.5,
  build: null, test: null, result: null, festival: null, handover: null, order: null, customer: null, toast: null,
};
const festival: NonNullable<UIState['festival']> = { gorge: 'Potters’ Gap', stood: true, stamps: { stood: true, light: true, handsOff: false }, clay: 33.2, light: 34, seconds: 60, first: null, why: null, unpassed: [], lastGorge: false, mode: 'solo', best: 31.4, share: null };
const rebuild: BuildView = {
  ...build, day: 4, title: 'Rebuild', tomorrow: 'band', tomorrowName: 'the marching band again', passed: ['weight', 'flood'], waiting: ['wind', 'frost', 'quake'], clay: 37, advice: 'The bridge swayed to the band’s own beat. Braces near the ends will stiffen it.',
  missing: 4, sway: { hz: 2.1, beat: 2, closeness: 0.9, verdict: 'Too close to the beat' }, notReady: null, tutorial: null, tip: { text: 'Brace, 0.6 t. Stops this bay swaying', x: innerWidth * 0.42, y: innerHeight * 0.5, bad: false }, canRedo: true,
};
const lost = { ...test, status: 'You lose today and the cheese', holding: [], failed: { first: 'Top block', why: 'It needs more support' } };
const cases: Record<string, [string, Screen, Partial<UIState>]> = {
  title: ['hero', 'title', {}], titlenew: ['hero', 'title', { hasSave: false, saveLabel: null, dailyBest: null }], map: ['build', 'map', {}], howto: ['build', 'howto', {}], settings: ['build', 'settings', {}],
  build: ['build', 'build', { build }], rebuild: ['rebuild', 'build', { build: rebuild, toast: 'Four pieces broke yesterday' }],
  ready: ['rebuild', 'build', { build: { ...rebuild, player: 1, advice: null, missing: 0, sway: null, passed: ['weight', 'flood', 'band', 'wind', 'frost', 'quake'], waiting: [], tomorrow: 'festival', tomorrowName: 'the Lantern Festival', allPassed: true, hasFrame: false, tip: { text: 'The cliff is in the way here', x: innerWidth * 0.6, y: innerHeight * 0.5, bad: true } } }],
  test: ['test', 'test', { test }], pause: ['test', 'test', { test: { ...test, paused: true } }], snap: ['snap', 'test', { test: lost }],
  band: ['band', 'test', { test: { ...test, day: 3, kind: 'band', name: 'The marching band', status: 'In step, and getting louder', band: { band: 0.66, sway: 0.7, verdict: 'Too close to the beat' }, canShout: true, holding: [], tutorial: 'They march in step. Shout to break it up' } }],
  final: ['final', 'test', { test: { ...test, day: 12, kind: 'festival', name: 'Lantern Festival', status: 'Everyone crosses at once', clay: 39, holdFor: 18.4, band: { band: 2, sway: 2.9, verdict: 'Well clear of the beat' }, canShout: true, poles: 2, holding: [{ text: 'Player one holds this post', x: innerWidth * 0.38, y: innerHeight * 0.52 }, { text: 'Player two holds this block', x: innerWidth * 0.48, y: innerHeight * 0.5 }], worst: { name: 'Left river post', use: 0.5 } } }],
  result: ['snap', 'result', { result: { day: 4, days: 12, kind: 'weight', name: 'The cheese cart', passed: false, first: 'Top block', why: 'It needs more support', fix: 'Stand two posts in the river, or use a thicker top block.', peak: { name: 'Top block', use: 1.1 }, brokenCount: 4, usedPole: true, next: 'The cheese cart again', daysLeft: 8 } }],
  resultok: ['test', 'result', { result: { day: 4, days: 12, kind: 'weight', name: 'The cheese cart', passed: true, first: null, why: null, fix: null, peak: { name: 'Top block', use: 0.84 }, brokenCount: 0, usedPole: false, next: 'The marching band', daysLeft: 8 } }],
  festival: ['final', 'festivalResult', { festival }],
  fell: ['final', 'festivalResult', { festival: { ...festival, stood: false, stamps: none, seconds: 41.3, first: 'Left river post', why: 'A log hit it while the cart was above', unpassed: ['Flood', 'Small quake'], mode: 'daily', share: 'Bridge Architect, daily gap 26 December\nHeld 41 of 60 seconds with 33.2 t of clay' } }],
  handover: ['build', 'handover', { handover: { title: 'Pass the mouse', text: 'You build from the right bank now. Close the gap your partner left you.', button: 'I am ready', player: 1 } }],
  order: ['build', 'order', { order: { gorge: 'Potters’ Gap', picker: 0, order: ['weight', 'band', 'flood', 'wind', 'frost', 'quake'] } }],
  customer: ['final', 'customerResult', { customer: { title: 'Player two built it better', lines: [{ name: 'Player one', passed: 4, festival: false, clay: 38.5 }, { name: 'Player two', passed: 6, festival: true, clay: 33 }] } }],
};
const [bg, screen, patch] = cases[name];
document.getElementById('stage')!.style.backgroundImage = `url(${new URL(`../docs/concept/${bg}.jpg`, import.meta.url)})`;
let state: UIState = { ...base, screen, ...patch };
const log: string[] = [];
const act = new Proxy({} as UIActions, {
  get: (_, k: keyof UIActions) => (...a: unknown[]) => {
    log.push(`${k}(${a.map((x) => JSON.stringify(x)).join()})`);
    if (k === 'go') state = { ...state, screen: a[0] as Screen };
    if (k === 'setSettings') state = { ...state, settings: { ...state.settings, ...(a[0] as object) } };
    if (k === 'setOrder' && state.order) state = { ...state, order: { ...state.order, order: a[0] as NonNullable<UIState['order']>['order'] } };
    if (k === 'select' && state.build) state = { ...state, build: { ...state.build, selected: a[0] as BuildView['selected'] } };
    if (k === 'tool' && state.build) state = { ...state, build: { ...state.build, tool: a[0] as BuildView['tool'] } };
    if (k === 'togglePause' && state.test) state = { ...state, test: { ...state.test, paused: !state.test.paused } };
  },
});
const ui = createUI(document.getElementById('ui')!, act, (n) => { if (n !== 'hover') log.push(`♪${n}`); });
const frame = () => { ui.render(state); requestAnimationFrame(frame); };
frame();
Object.assign(window, { log });
