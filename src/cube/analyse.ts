import { faceOf, apply, FACES, pieceSize, SLOTS, SOLVED, type Move, type State } from './engine.ts';
import { isSolved, view, view222 } from './frame.ts';
import type { Step, StepKind } from './method.ts';

const slots = (keep: (i: number) => boolean) => SOLVED.filter(keep);
const isHome = (v: State, list: number[]) => list.every((i) => v[i] === i);

/** For each face, seen as the bottom: its cross, its four pairs, and the stickers of the opposite face. */
const SIDES = FACES.map((face) => {
  const n = SLOTS[FACES.indexOf(face) * 9 + 4]!.normal;
  const level = (i: number) => SLOTS[i]!.pos.reduce((sum, v, k) => sum + v * n[k]!, 0);
  const keyOf = (i: number) => SLOTS[i]!.pos.map((v, k) => (n[k] ? 0 : v)).join();
  const inPairs = slots((i) => (pieceSize(i) === 3 && level(i) === 1) || (pieceSize(i) === 2 && level(i) === 0));
  return {
    face,
    cross: slots((i) => pieceSize(i) === 2 && level(i) === 1),
    pairs: [...new Set(inPairs.map(keyOf))].map((k) => inPairs.filter((i) => keyOf(i) === k)),
    top: slots((i) => SLOTS[i]!.normal.every((v, k) => v === -n[k]!)),
  };
});

/** How far a 3x3 is, built from one side: 1 for the cross, one more per pair, then the last layer. */
function level333(state: State, side: (typeof SIDES)[number]): number {
  const v = view(state);
  if (!isHome(v, side.cross)) return 0;
  const pairs = side.pairs.filter((p) => isHome(v, p)).length;
  if (pairs < 4) return 1 + pairs;
  if (isSolved(state, 3)) return 7;
  return side.top.every((i) => faceOf(v[i]!) === faceOf(side.top[0]!)) ? 6 : 5;
}

/** How far a 2x2 is: 1 for a face of one colour, 2 for the opposite one too, 3 when solved. */
function level222(state: State, side: (typeof SIDES)[number]): number {
  // A side is a colour here, wherever it sits, since a 2x2 has no centres.
  if (isSolved(state, 2)) return 3;
  const v = view222(state);
  const oneColour = FACES.filter((_, f) => new Set([0, 2, 6, 8].map((k) => faceOf(v[f * 9 + k]!))).size === 1);
  const colours = oneColour.map((f) => faceOf(v[FACES.indexOf(f) * 9]!));
  if (!colours.includes(side.face)) return 0;
  return colours.includes(faceOf(side.top[0]!)) ? 2 : 1;
}

const KINDS: Record<2 | 3, StepKind[]> = {
  3: ['cross', 'pair', 'pair', 'pair', 'pair', 'oll', 'pll'],
  2: ['face', 'oll', 'pbl'],
};

/**
 * Cuts a solution into the steps of the usual method. The side it was built from is the one whose
 * first layers were done first. Returns what is left after the last finished step as `rest`.
 */
export function analyse(start: State, moves: Move[], size: 2 | 3): { steps: Step[]; rest: Move[]; solved: boolean } {
  const states = [start];
  for (const m of moves) states.push(apply(states.at(-1)!, [m]));
  const kinds = KINDS[size];
  const level = size === 3 ? level333 : level222;
  const solved = isSolved(states.at(-1)!, size);

  const built = SIDES.map((side) => {
    // For each step, how many moves had been done when it was first finished.
    const ends: number[] = kinds.map(() => Infinity);
    states.forEach((s, i) => {
      const reached = level(s, side);
      for (let k = 0; k < reached; k++) ends[k] = Math.min(ends[k]!, i);
    });
    // Solved is the end only if it stays so.
    ends[kinds.length - 1] = solved ? moves.length : Infinity;
    return ends;
  });
  const order = size === 3 ? [4, 3, 2, 1, 0] : [1, 0];
  const compare = (a: number, b: number) => (a === b ? 0 : a < b ? -1 : 1);
  const ends = built.toSorted((a, b) => order.reduce((r, k) => r || compare(a[k]!, b[k]!), 0))[0]!;

  const steps: Step[] = [];
  let from = 0;
  ends.forEach((end, k) => {
    if (end === Infinity || end <= from) return;
    steps.push({ kind: kinds[k]!, moves: moves.slice(from, end) });
    from = end;
  });
  return { steps, rest: moves.slice(from), solved };
}
