import { printOf } from '../sim/board.ts';
import { clay } from '../sim/bridge.ts';
import type { Design, Level, Piece, Pt, TestKind, TrialKind } from '../sim/types.ts';
import type { Mode, Stamps } from '../contracts.ts';

/** One test a bridge has been through. It speaks for exactly that bridge: change a piece and it no longer counts. */
export interface Entry { print: string; kind: TestKind; passed: boolean; usedPole: boolean }
/** Everything on the desk for one gap. Plain data, so it can be saved. */
export interface Job {
  levelId: string;
  mode: Mode;
  /** three drawings side by side, so a new idea does not cost the old one */
  sheets: [Design, Design, Design];
  sheet: number;
  log: Entry[];
  /** tests run so far, passed or not */
  runs: number;
  daily?: string;
}
export const SHEETS = 3;
/** Test runs each builder gets from a bad customer. */
export const CUSTOMER_RUNS = 8;
const KEEP = 80;

export const newJob = (l: Level, mode: Mode): Job => ({ levelId: l.id, mode, sheets: [{ pieces: [] }, { pieces: [] }, { pieces: [] }], sheet: 0, log: [], runs: 0 });
export const designOf = (j: Job): Design => j.sheets[j.sheet];
export function setDesign(j: Job, d: Design): void { j.sheets[j.sheet] = d; }

/** The latest result of this exact bridge in a test. */
const last = (j: Job, print: string, kind: TestKind) => j.log.findLast((e) => e.kind === kind && e.print === print);
export function stateOf(j: Job, kind: TestKind): 'new' | 'passed' | 'failed' {
  const e = last(j, printOf(designOf(j)), kind);
  return e ? (e.passed ? 'passed' : 'failed') : 'new';
}
export const passedAll = (l: Level, j: Job): boolean => l.tests.every((k) => stateOf(j, k) === 'passed');
export const passes = (l: Level, j: Job): TestKind[] => l.tests.filter((k) => stateOf(j, k) === 'passed');
/** True when no test this bridge relied on was passed with someone holding it up. */
export function stoodAlone(l: Level, j: Job): boolean {
  const print = printOf(designOf(j));
  return l.tests.every((k) => { const e = last(j, print, k); return !!e && e.passed && !e.usedPole; });
}
export function record(j: Job, kind: TrialKind, passed: boolean, usedPole: boolean): void {
  j.runs++;
  if (kind === 'festival') return;
  j.log.push({ print: printOf(designOf(j)), kind, passed, usedPole });
  if (j.log.length > KEEP) j.log.splice(0, j.log.length - KEEP);
}
export const stampsFor = (l: Level, j: Job, stood: boolean, usedPole: boolean): Stamps => ({
  stood, light: stood && clay(designOf(j)) < l.light, handsOff: stood && !usedPole && stoodAlone(l, j),
});

// ---------- two builders, one bridge ----------
const reach = (p: Piece) => [Math.min(p.a[0], p.b[0]), Math.max(p.a[0], p.b[0])];
/** The middle joint belongs to both; everything else to the bank it is on. */
export const ownPoint = (bank: 0 | 1, p: Pt): boolean => (bank ? p[0] >= 0 : p[0] <= 0);
export function ownPiece(bank: 0 | 1, p: Piece): boolean { const [a, b] = reach(p); return bank ? a >= 0 : b <= 0; }
