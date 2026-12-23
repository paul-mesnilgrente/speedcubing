import type { Puzzle } from '../algs/catalog.ts';
import { apply, faceOf, formatAlg, invert, parseAlg, pieceSize, SOLVED, type Move, type State } from './engine.ts';
import { hold222, holdOf, view, view222 } from './frame.ts';
import { kitOf } from './kit.ts';
import { orbitsOf } from './pieces.ts';
import { applySkewb, holdSkewb, parseSkewb, shortestSkewb, simplifySkewb } from './skewb.ts';

/* ---- 2x2: the shortest solution, searched from both ends ---- */

const TURNS = ['R', 'U', 'F'].flatMap((f) => ['', "'", '2'].map((n) => f + n));
const CORNERS = SOLVED.filter((i) => pieceSize(i) === 3);
const index = new Map(CORNERS.map((s, i) => [s, i]));
const TARGETS = TURNS.map((m) => {
  const after = apply(SOLVED, m);
  return CORNERS.map((s) => index.get(after.indexOf(s))!);
});
/** One sticker of six of the corners is enough: the back corner stays, and the last one follows. */
const TRACKED = CORNERS.filter((i) => 'UD'.includes(faceOf(i))).filter((i) => ![SOLVED[33], SOLVED[29]].includes(i));
const WEIGHTS = TRACKED.map((_, i) => 24 ** i);

type Level = Map<number, number>; // position -> the turn that led there
const START = 9;
function expand(levels: Level[]): Level {
  const last = levels.at(-1)!;
  const next: Level = new Map();
  for (const [key, turn] of last) {
    for (let m = 0; m < 9; m++) {
      if (turn !== START && Math.floor(m / 3) === Math.floor(turn / 3)) continue;
      const to = turnKey(key, m);
      if (!next.has(to) && !last.has(to) && !levels.at(-2)?.has(to)) next.set(to, m);
    }
  }
  return next;
}
function turnKey(key: number, m: number): number {
  let to = 0;
  for (const w of WEIGHTS) {
    to += TARGETS[m]![key % 24]! * w;
    key = Math.floor(key / 24);
  }
  return to;
}
const undo = (m: number) => (m % 3 === 2 ? m : m - (m % 3) + 1 - (m % 3));
const keyOf = (state: State) => TRACKED.reduce((n, s, i) => n + index.get(state.indexOf(s))! * WEIGHTS[i]!, 0);
/** The turns from the start of a search to a position, last first. */
function trace(levels: Level[], depth: number, key: number): number[] {
  const path: number[] = [];
  for (let d = depth; d > 0; d--) {
    const m = levels[d]!.get(key)!;
    path.push(m);
    key = turnKey(key, undo(m));
  }
  return path;
}

const fromSolved: Level[] = [new Map([[keyOf(SOLVED), START]])];

export function shortest222(state: State): Move[] {
  const fromState: Level[] = [new Map([[keyOf(view222(state)), START]])];
  for (let total = 0; total <= 11; total++) {
    // Take turns, so that neither side grows beyond six turns.
    if (total) {
      const side = fromState.length < fromSolved.length ? fromState : fromSolved;
      if (fromState.length + fromSolved.length - 2 < total) side.push(expand(side));
    }
    const a = Math.min(fromState.length - 1, total);
    const b = total - a;
    if (b >= fromSolved.length) continue;
    const [small, large] = fromState[a]!.size < fromSolved[b]!.size ? [fromState[a]!, fromSolved[b]!] : [fromSolved[b]!, fromState[a]!];
    for (const key of small.keys()) {
      if (!large.has(key)) continue;
      const path = [...trace(fromState, a, key).reverse(), ...trace(fromSolved, b, key).map(undo)];
      return parseAlg(path.map((m) => TURNS[m]).join(' '))!;
    }
  }
  throw new Error('No solution found');
}

/* ---- 3x3: a short solution, about 20 turns, from cubing.js ---- */

async function short333(state: State): Promise<Move[]> {
  const [{ cube3x3x3 }, { KPattern }, { experimentalSolve3x3x3IgnoringCenters }] = await Promise.all([
    import('cubing/puzzles'), import('cubing/kpuzzle'), import('cubing/search'),
  ]);
  const { corners, edges } = orbitsOf(view(state));
  const kpuzzle = await cube3x3x3.kpuzzle();
  const { CENTERS } = kpuzzle.defaultPattern().patternData;
  const pattern = new KPattern(kpuzzle, { CORNERS: corners, EDGES: edges, CENTERS: CENTERS! });
  return parseAlg((await experimentalSolve3x3x3IgnoringCenters(pattern)).toString())!;
}

export async function shortSolution(state: State, puzzle: Puzzle): Promise<Move[]> {
  const kit = kitOf(puzzle);
  if (kit.isSolved(state)) return [];
  const moves = puzzle === 'skewb' ? shortestSkewb(state) : puzzle === '222' ? shortest222(state) : await short333(state);
  if (!kit.isSolved(kit.apply(state, moves))) throw new Error('Wrong solution');
  return moves;
}

/** Moves that bring a solved cube to this position, held the same way. */
export async function scrambleTo(state: State, puzzle: Puzzle): Promise<string> {
  const undone = invert(await shortSolution(state, puzzle));
  if (puzzle === 'skewb') {
    const hold = parseSkewb(holdSkewb(applySkewb(state, invert(undone))))!;
    return kitOf(puzzle).writeScramble(simplifySkewb([...hold, ...undone]));
  }
  const after = apply(state, invert(undone));
  // The solved cube left at the end can be held in another way than usual.
  return formatAlg([...parseAlg(puzzle === '222' ? hold222(after) : holdOf(after))!, ...undone]);
}
