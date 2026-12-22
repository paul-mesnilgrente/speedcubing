import type { Puzzle } from '../algs/catalog.ts';
import { apply, faceOf, formatAlg, parseAlg, pieceSize, simplify, SLOTS, SOLVED, type State } from '../cube/engine.ts';

/**
 * The beginner methods, written as rules a program can follow. It lets a lesson hand out positions
 * to practise one step and show the way out of them, using only the moves that lesson teaches.
 * The cube is held with the last layer on top.
 */
export type StepId =
  | 'corners' | 'middle' | 'yellow-cross' | 'yellow-edges' | 'corner-place' | 'corner-twist'
  | '2x2-layer' | '2x2-orient' | '2x2-permute';

/** One thing to do: turn the whole cube, turn the top layer, then do the moves some number of times. */
export interface Action {
  turn: string;
  top: string;
  alg: string;
  times: number;
}

export const TRIGGER = "R U R' U'";
export const EDGE_RIGHT = "U R U' R' U' F' U F";
export const EDGE_LEFT = "U' L' U L U F U' F'";
export const LINE = "F R U R' U' F'";
export const SUNE = "R U R' U R U2 R'";
export const CORNER_CYCLE = "U R U' L' U R' U' L";
export const TWIST = "R' D' R D";
export const CORNER_SWAP = "R U R' F' R U R' U' R' F R2 U' R'";

const QUARTERS = [0, 1, 2, 3] as const;
const times = (name: string, n: number) => ['', name, `${name}2`, `${name}'`][n % 4]!;

const all = SOLVED.map((i) => i);
const layer = (y: number, size: number) => all.filter((i) => SLOTS[i]!.pos[1] === y && pieceSize(i) === size);
const cross = layer(-1, 2);
const lowCorners = layer(-1, 3);
const middle = layer(0, 2);
const topEdges = layer(1, 2);
const topCorners = layer(1, 3);
const home = (s: State, slots: number[]) => slots.every((i) => s[i] === i);
const yellowUp = (s: State, slots: number[]) => slots.every((i) => faceOf(i) !== 'U' || faceOf(s[i]!) === 'U');
/** Whether each piece is in its own place, whichever way it is twisted. */
const inPlace = (s: State, slots: number[]) =>
  slots.every((i) => SLOTS[s[i]!]!.pos.join() === SLOTS[i]!.pos.join());
/** Number of pieces of `slots` that are solved. Counts stickers, which comes to the same thing. */
const solvedCount = (s: State, slots: number[], size: number) => {
  const key = (i: number) => SLOTS[i]!.pos.join();
  const wrong = new Set(slots.filter((i) => s[i] !== i).map(key));
  return slots.length / size - wrong.size;
};
const upToTop = (s: State, test: (s: State) => boolean) => QUARTERS.some((n) => test(apply(s, times('U', n))));

interface Step {
  puzzle: Puzzle;
  /** Whether everything up to and including this step is done. */
  done: (s: State) => boolean;
  /** Moves that leave the earlier steps alone, to make positions from. */
  mix: string[];
  mixes: number;
  tools: { alg: string; max: number }[];
  /** With this, the step is done piece by piece: the tools must raise it. */
  score?: (s: State) => number;
}

const onlyCorners = (s: State) => home(s, lowCorners);
const twoLayers = (s: State) => home(s, [...cross, ...lowCorners, ...middle]);
const slotMoves = ['U', 'U2', "U'"].flatMap((u) => [`R ${u} R'`, `L' ${u} L`, `F' ${u} F`, `R' ${u} R`, `L ${u} L'`]);
const edgeMoves = [EDGE_RIGHT, EDGE_LEFT];

export const STEPS: Record<StepId, Step> = {
  corners: {
    puzzle: '333', mix: slotMoves, mixes: 6, tools: [{ alg: TRIGGER, max: 5 }],
    done: (s) => home(s, [...cross, ...lowCorners]), score: (s) => (home(s, cross) ? solvedCount(s, lowCorners, 3) : -1),
  },
  middle: {
    puzzle: '333', mix: edgeMoves, mixes: 3, tools: edgeMoves.map((alg) => ({ alg, max: 1 })),
    done: twoLayers, score: (s) => (home(s, [...cross, ...lowCorners]) ? solvedCount(s, middle, 2) : -1),
  },
  'yellow-cross': {
    puzzle: '333', mix: [LINE, SUNE, "F U R U' R' F'"], mixes: 3, tools: [{ alg: LINE, max: 1 }],
    done: (s) => twoLayers(s) && yellowUp(s, topEdges),
  },
  'yellow-edges': {
    puzzle: '333', mix: [SUNE, CORNER_CYCLE], mixes: 3, tools: [{ alg: SUNE, max: 1 }],
    done: (s) => twoLayers(s) && upToTop(s, (v) => home(v, topEdges)),
  },
  'corner-place': {
    puzzle: '333', mix: [CORNER_CYCLE, "R U R' U R U2 R' L' U' L U' L' U2 L"], mixes: 2, tools: [{ alg: CORNER_CYCLE, max: 1 }],
    done: (s) => twoLayers(s) && upToTop(s, (v) => home(v, topEdges) && inPlace(v, topCorners)),
  },
  'corner-twist': {
    puzzle: '333', mix: ["R U R' U R U2 R' L' U' L U' L' U2 L"], mixes: 2, tools: [],
    done: (s) => upToTop(s, (v) => home(v, all)),
  },
  '2x2-layer': {
    puzzle: '222', mix: slotMoves.filter((m) => !m.startsWith('L ')), mixes: 4, tools: [{ alg: TRIGGER, max: 5 }],
    done: onlyCorners, score: (s) => solvedCount(s, lowCorners, 3),
  },
  '2x2-orient': {
    puzzle: '222', mix: [SUNE, LINE, CORNER_SWAP], mixes: 2, tools: [{ alg: SUNE, max: 1 }],
    done: (s) => onlyCorners(s) && yellowUp(s, topCorners),
  },
  '2x2-permute': {
    puzzle: '222', mix: [CORNER_SWAP], mixes: 2, tools: [{ alg: CORNER_SWAP, max: 1 }],
    done: (s) => onlyCorners(s) && upToTop(s, (v) => home(v, topCorners)),
  },
};

const run = (s: State, turn: number, top: number, alg: string, n: number) =>
  apply(s, `${times('y', turn)} ${times('U', top)} ${Array(n).fill(alg).join(' ')} ${times('y', 4 - turn)}`);

type Node = { s: State; path: Action[]; hold: number };

/** The fewest uses of the tools that reach the target, or null when `depth` of them are not enough. */
function search(from: Node, tools: Step['tools'], reached: (s: State) => boolean, depth: number): Node | null {
  if (reached(from.s)) return from;
  let level = [from];
  const seen = new Set([from.s.join()]);
  for (let d = 0; d < depth; d++) {
    const next: Node[] = [];
    // Fewer repeats first, then as little turning of the whole cube as possible.
    for (const node of level)
      for (let n = 1; n <= Math.max(...tools.map((tool) => tool.max)); n++)
        for (const turn of [0, 1, 3, 2])
          for (const top of QUARTERS)
            for (const { alg, max } of tools) {
              if (n > max) continue;
              const hold = (node.hold + turn) % 4;
              const s = run(node.s, hold, top, alg, n);
              const id = s.join();
              if (seen.has(id)) continue;
              seen.add(id);
              const found = { s, hold, path: [...node.path, { turn: times('y', turn), top: times('U', top), alg, times: n }] };
              if (reached(s)) return found;
              next.push(found);
            }
    level = next;
  }
  return null;
}

/** Turns each badly twisted corner in the front right, moving on with the top layer only. */
function twistCorners(from: Node): Node {
  let { s } = from;
  const path: Action[] = [];
  let top = 0;
  for (let i = 0; i < 4; i++) {
    let n = 0;
    while (faceOf(s[8]!) !== 'U') {
      s = apply(s, TWIST);
      n++;
    }
    if (n) {
      path.push({ turn: '', top: times('U', top), alg: TWIST, times: n });
      top = 0;
    }
    s = apply(s, 'U');
    top++;
  }
  return { s, path, hold: 0 };
}

/** What to do to finish a step, with the moves its lesson teaches. */
export function solveStep(id: StepId, start: State): Action[] {
  const step = STEPS[id];
  let node: Node = { s: start, path: [], hold: 0 };
  if (id === 'corner-twist') node = twistCorners(node);
  while (step.score && !step.done(node.s)) {
    const now = step.score(node.s);
    const better = search(node, step.tools, (s) => step.score!(s) > now, 2);
    if (!better) throw new Error(`Stuck at ${id}`);
    node = better;
  }
  const end = search(node, step.tools, step.done, 3);
  if (!end) throw new Error(`Stuck at ${id}`);
  // Bring the finished top layer in line with the rest.
  const last = ['yellow-edges', 'corner-place', 'corner-twist', '2x2-permute'].includes(id)
    ? QUARTERS.find((n) => home(apply(end.s, times('U', n)), id === '2x2-permute' ? topCorners : topEdges))!
    : 0;
  return last ? [...end.path, { turn: '', top: times('U', last), alg: '', times: 0 }] : end.path;
}

export const actionsToAlg = (actions: Action[]) =>
  formatAlg(simplify(parseAlg(actions.map((a) => `${a.turn} ${a.top} ${Array(a.times).fill(a.alg).join(' ')}`).join(' '))!));

const pick = <T,>(items: T[]) => items[Math.floor(Math.random() * items.length)]!;

/** Moves to do on a solved cube, last layer on top, that leave only this step and the next ones to do. */
export function drillSetup(id: StepId): string {
  const step = STEPS[id];
  for (;;) {
    const parts = Array.from({ length: step.mixes }, () => `${times('U', pick([...QUARTERS]))} ${pick(step.mix)}`);
    const alg = simplify(parseAlg(parts.join(' '))!);
    if (!step.done(apply(SOLVED, alg))) return formatAlg(alg);
  }
}
