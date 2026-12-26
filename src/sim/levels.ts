import type { Level } from './types.ts';

const base: Level = {
  id: '', name: '', rule: '', brief: '',
  bays: 10, bay: 3, hasFrame: true, hasRiver: true, piers: [3, 7], days: 12, clay: 40, light: 34,
  stock: { slab: 10, arch: 10, post: 11, cable: 4, brace: 6, spring: 4 },
  order: ['weight', 'band', 'flood', 'wind', 'frost', 'quake'],
  cart: 2.6, bandHz: 2, band: 0.9, gale: 0.8, logs: 20, frost: 5e-4, quakeX: 0.009, quakeY: 0.004, quakeZ: 0.01, quakeRoll: 0.006, quakeShake: 0.0006,
  windBase: 0, ledge: 0, thaw: 0, creep: 0,
};

export const LEVELS: Level[] = [
  {
    ...base, id: 'potters', name: 'Potters’ Gap',
    rule: 'A short, calm gap by the kilns.',
    brief: 'Close the arch from cliff to cliff and stand a post on every joint. Watch the crackle: the brightest piece breaks first.',
    bays: 8, piers: [3, 5], stock: { slab: 8, arch: 8, post: 9, cable: 4, brace: 6, spring: 4 },
    order: ['weight', 'flood', 'band', 'wind', 'frost', 'quake'],
    cart: 2.6, bandHz: 2.8, gale: 1.2, frost: 7e-4, quakeX: 0.012, quakeShake: 0.0008,
  },
  {
    ...base, id: 'narrows', name: 'Whistling Narrows',
    rule: 'The wind never stops here.',
    brief: 'Every test comes with a side wind, so spring feet are always being pushed. Brace the end bays first.',
    bays: 9, piers: [3, 6], stock: { slab: 9, arch: 9, post: 10, cable: 4, brace: 6, spring: 4 },
    order: ['wind', 'weight', 'frost', 'band', 'flood', 'quake'],
    cart: 6.4, bandHz: 2.4, gale: 0.95, windBase: 0.28, frost: 5.5e-4, quakeX: 0.008, quakeZ: 0.005, quakeRoll: 0.003,
  },
  {
    ...base, id: 'ledge', name: 'Weak Ledge',
    rule: 'The right cliff holds half as much.',
    brief: 'Hang weight from the left mast with cables. A tall arch also pushes less on the ledge than a low one.',
    bays: 10, piers: [3, 6], ledge: 235,
    order: ['band', 'weight', 'quake', 'flood', 'wind', 'frost'],
    cart: 2.6, bandHz: 2.1, gale: 0.62,
  },
  {
    ...base, id: 'icehouse', name: 'Icehouse Ford',
    rule: 'It freezes and thaws every day.',
    brief: 'The whole bridge shrinks and stretches in every test. Spring feet let it move, but they bounce with the band and slip in a gale.',
    bays: 9, piers: [3, 6], thaw: 0.2, stock: { slab: 9, arch: 9, post: 10, cable: 4, brace: 6, spring: 4 },
    order: ['frost', 'band', 'weight', 'quake', 'wind', 'flood'],
    cart: 3.4, bandHz: 2, gale: 0.62, frost: 6e-4,
  },
  {
    ...base, id: 'shelf', name: 'Rumble Shelf',
    rule: 'The right cliff creeps away a little each day.',
    brief: 'The gap is wider every morning, so a firm bridge starts each test already stretched. Take the gale early if you can.',
    bays: 10, piers: [4, 6], creep: 0.0003,
    order: ['quake', 'wind', 'weight', 'frost', 'flood', 'band'],
    cart: 3, bandHz: 1.8, gale: 0.5, frost: 5e-4, quakeX: 0.007, quakeShake: 0.0005,
  },
  {
    ...base, id: 'drop', name: 'The Long Drop',
    rule: 'No river, no arch: only what the masts can carry.',
    brief: 'Share the cables between both masts and leave no long gap between them. Thick slabs stand up to the wind.',
    bays: 13, piers: [], hasFrame: false, hasRiver: false, stock: { slab: 13, arch: 0, post: 0, cable: 10, brace: 8, spring: 2 },
    order: ['weight', 'frost', 'wind', 'band', 'quake', 'flood'],
    cart: 1.6, bandHz: 2, band: 0.8, gale: 0.3, logs: 7.5, frost: 3.5e-4, quakeX: 0.005, quakeShake: 0.0004,
  },
];
export const levelById = (id: string): Level => LEVELS.find((l) => l.id === id)!;
