import type { KPattern } from 'cubing/kpuzzle';
import { crossLength, randomCrossSolution } from '../cube/cross.ts';
import type { Face } from '../cube/engine.ts';
import { pairsDone } from '../cube/f2l.ts';
import { COLOURS, heldAfter, type Colour } from '../cube/hold.ts';
import { medianOf } from './coach.ts';
import type { Drill } from './db.ts';
import { nextScramble } from './scramble.ts';

/** Number of moves of the shortest solution of the cross. */
export const CROSS_LEVELS = ['2', '3', '4', '5', '6', 'any'] as const;
export type CrossLevel = (typeof CROSS_LEVELS)[number];
/** Number of pairs left to solve. */
export const F2L_LEVELS = ['1', '2', '3', '4'] as const;
export type F2lLevel = (typeof F2L_LEVELS)[number];

export const TEMPO = { min: 30, max: 240, step: 5 };
export const clampTempo = (bpm: number) =>
  Math.min(TEMPO.max, Math.max(TEMPO.min, Math.round(bpm / TEMPO.step) * TEMPO.step || TEMPO.min));

/** How many times the user had to wait for the next pair. */
export const PAUSES = ['none', 'some', 'many'] as const;
export type Pauses = (typeof PAUSES)[number];
/** Faster when it was easy, slower when it was too fast to look ahead. */
export const nextTempo = (bpm: number, pauses: Pauses) => clampTempo(bpm + { none: 5, some: 0, many: -5 }[pauses]);

/** Seconds under which a level is considered comfortable. */
const COMFORT: Record<string, number> = {
  'cross-2': 2, 'cross-3': 3, 'cross-4': 4, 'cross-5': 5, 'cross-6': 6,
  'f2l-1': 5, 'f2l-2': 10, 'f2l-3': 15,
};
/** The next level, once the last five times at this one are usually comfortable. */
export function levelUp(step: 'cross' | 'f2l', level: string, times: number[]): string | null {
  const comfort = COMFORT[`${step}-${level}`];
  if (!comfort || times.length < 5 || medianOf(times.slice(-5)) >= comfort * 1000) return null;
  const levels: readonly string[] = step === 'cross' ? CROSS_LEVELS : F2L_LEVELS;
  return levels[levels.indexOf(level) + 1] ?? null;
}

/** Highest tempo held without waiting. */
export const bestTempo = (drills: Pick<Drill, 'bpm' | 'pauses'>[]) =>
  drills.reduce<number | null>((m, d) => (d.pauses === 'none' && d.bpm && d.bpm > (m ?? 0) ? d.bpm : m), null);

// Order of the pieces in cubing.js.
const EDGES = ['UF', 'UR', 'UB', 'UL', 'DF', 'DR', 'DB', 'DL', 'FR', 'FL', 'BR', 'BL'];
const CORNERS = ['UFR', 'URB', 'UBL', 'ULF', 'DRF', 'DFL', 'DLB', 'DBR'];
const OPPOSITE: Record<Face, Face> = { U: 'D', D: 'U', R: 'L', L: 'R', F: 'B', B: 'F' };

function shuffle<T>(list: T[]): T[] {
  const out = [...list];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [out[i], out[j]] = [out[j]!, out[i]!];
  }
  return out;
}
const isOdd = (pieces: number[]) =>
  pieces.reduce((n, p, i) => n + pieces.slice(i + 1).filter((q) => q < p).length, 0) % 2 === 1;

/** Puts the pieces that may move in random places, in random directions. */
function mix(count: number, turns: number, free: number[]) {
  const pieces = Array.from({ length: count }, (_, i) => i);
  const orientation = pieces.map(() => 0);
  const placed = shuffle(free);
  free.forEach((slot, i) => (pieces[slot] = placed[i]!));
  let total = 0;
  free.slice(1).forEach((slot) => (total += orientation[slot] = Math.floor(Math.random() * turns)));
  orientation[free[0]!] = (turns - (total % turns)) % turns;
  return { pieces, orientation };
}

/** A random cube where the cross is solved, and all the pairs but `pairsLeft`. */
async function randomPattern(cross: Face, pairsLeft: number): Promise<KPattern> {
  const [{ cube3x3x3 }, { KPattern }] = await Promise.all([import('cubing/puzzles'), import('cubing/kpuzzle')]);
  const kpuzzle = await cube3x3x3.kpuzzle();
  const top = OPPOSITE[cross];
  const middle = EDGES.filter((e) => !e.includes(cross) && !e.includes(top));
  const open = shuffle(middle).slice(0, pairsLeft);
  const freeEdges = EDGES.flatMap((e, i) => (e.includes(top) || open.includes(e) ? [i] : []));
  const freeCorners = CORNERS.flatMap((c, i) =>
    c.includes(top) || open.some((e) => [...e].every((f) => c.includes(f))) ? [i] : [],
  );
  const edges = mix(12, 2, freeEdges);
  const corners = mix(8, 3, freeCorners);
  if (isOdd(edges.pieces) !== isOdd(corners.pieces)) {
    const [a, b] = freeEdges as [number, number];
    [edges.pieces[a], edges.pieces[b]] = [edges.pieces[b]!, edges.pieces[a]!];
  }
  return new KPattern(kpuzzle, {
    ...kpuzzle.defaultPattern().patternData, EDGES: edges, CORNERS: corners,
  });
}

/** Moves that take a solved cube to this state. They say nothing about how to solve the step. */
async function scrambleTo(pattern: KPattern): Promise<string> {
  const { experimentalSolve3x3x3IgnoringCenters } = await import('cubing/search');
  // Inverting a half turn gives "U2'", which only confuses.
  return (await experimentalSolve3x3x3IgnoringCenters(pattern)).invert().toString().replaceAll("2'", '2');
}

async function crossScramble(colour: Colour, level: CrossLevel): Promise<string> {
  if (level === 'any') return nextScramble('333');
  const { face, rotation } = COLOURS[colour]!;
  const pattern = await randomPattern(face, 4);
  // Undoes a cross solution written for a cube held with the cross at the bottom.
  const { Alg } = await import('cubing/alg');
  const hold = new Alg(rotation);
  const undo = hold.concat(new Alg(randomCrossSolution(Number(level))).invert()).concat(hold.invert());
  const scramble = await scrambleTo(pattern.applyAlg(undo));
  if (crossLength(heldAfter(scramble, colour)) !== Number(level)) throw new Error('Wrong cross scramble');
  return scramble;
}

async function f2lScramble(colour: Colour, level: F2lLevel): Promise<string> {
  for (;;) {
    const scramble = await scrambleTo(await randomPattern(COLOURS[colour]!.face, Number(level)));
    // Now and then a pair falls into place by chance.
    if (pairsDone(heldAfter(scramble, colour)) === 4 - Number(level)) return scramble;
  }
}

export type StepRequest = { step: 'cross'; colour: Colour; level: CrossLevel } | { step: 'f2l'; colour: Colour; level: F2lLevel };
const generate = (r: StepRequest) => (r.step === 'cross' ? crossScramble(r.colour, r.level) : f2lScramble(r.colour, r.level));

let ready: { key: string; scramble: Promise<string> } | undefined;
/** A scramble for one step. The following one is prepared in the background. */
export async function nextStepScramble(request: StepRequest): Promise<string> {
  const key = JSON.stringify(request);
  const current = ready?.key === key ? ready.scramble : generate(request);
  ready = undefined;
  const scramble = await current;
  const next = generate(request);
  ready = { key, scramble: next };
  next.catch(() => {
    if (ready?.scramble === next) ready = undefined;
  });
  return scramble;
}
