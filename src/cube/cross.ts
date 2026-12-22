import { apply, faceOf, formatMove, pieceSize, SOLVED, type Move, type State } from './engine.ts';

/**
 * Finds every shortest solution of the cross, on the bottom face.
 *
 * A cross is where the four bottom edges are. The bottom sticker of an edge can be in 24 places,
 * which also tells which way round the edge is, so a cross is a number in base 24.
 */
const PLACES = SOLVED.filter((i) => pieceSize(i) === 2);
const placeOf = new Map(PLACES.map((slot, i) => [slot, i]));
const CROSS = PLACES.filter((i) => faceOf(i) === 'D');

const MOVES: Move[] = ['U', 'D', 'R', 'L', 'F', 'B'].flatMap((family) =>
  ([1, 2, 3] as const).map((amount) => ({ family, amount })),
);
/** For each move, where each place goes. */
const goes = MOVES.map((m) => {
  const after = apply(SOLVED, [m]);
  return PLACES.map((slot) => placeOf.get(after.indexOf(slot))!);
});

const encode = (places: number[]) => places.reduce((n, p) => n * 24 + p, 0);
function turn(code: number, move: number): number {
  const to = goes[move]!;
  return (
    to[Math.floor(code / 13824)]! * 13824 + to[Math.floor(code / 576) % 24]! * 576 + to[Math.floor(code / 24) % 24]! * 24 + to[code % 24]!
  );
}
const SOLVED_CROSS = encode(CROSS.map((s) => placeOf.get(s)!));
const UNKNOWN = 255;

let table: { distance: Uint8Array; byDistance: number[][] } | undefined;
/** Number of moves left for every cross. Takes a moment the first time. */
function distances() {
  if (table) return table;
  const distance = new Uint8Array(24 ** 4).fill(UNKNOWN);
  distance[SOLVED_CROSS] = 0;
  const byDistance = [[SOLVED_CROSS]];
  for (let layer = byDistance[0]!; layer.length; layer = byDistance.at(-1)!) {
    const next: number[] = [];
    for (const code of layer) {
      for (let m = 0; m < MOVES.length; m++) {
        const to = turn(code, m);
        if (distance[to] !== UNKNOWN) continue;
        distance[to] = byDistance.length;
        next.push(to);
      }
    }
    byDistance.push(next);
  }
  byDistance.pop();
  return (table = { distance, byDistance });
}

/** How many crosses need each number of moves. */
export const crossCounts = () => distances().byDistance.map((l) => l.length);

const codeOf = (held: State) => encode(CROSS.map((s) => placeOf.get(held.indexOf(s))!));
export const crossLength = (held: State): number => distances().distance[codeOf(held)]!;

/** How awkward a solution is to turn: back turns and half turns are slower. */
const effort = (moves: number[]) =>
  moves.reduce((n, m) => n + ({ B: 3, F: 1.5 }[MOVES[m]!.family] ?? 1) + (MOVES[m]!.amount === 2 ? 0.4 : 0), 0);

function shortest(code: number, max: number): number[][] {
  const { distance } = distances();
  const found: number[][] = [];
  const walk = (at: number, path: number[]) => {
    if (found.length >= max) return;
    const left = distance[at]!;
    if (!left) return void found.push(path);
    const previous = path.at(-1);
    for (let m = 0; m < MOVES.length; m++) {
      // Opposite faces can be turned in any order: keep only one.
      if (previous !== undefined && Math.floor(previous / 6) === Math.floor(m / 6) && m < previous) continue;
      const to = turn(at, m);
      if (distance[to] === left - 1) walk(to, [...path, m]);
    }
  };
  walk(code, []);
  return found.sort((a, b) => effort(a) - effort(b));
}

const write = (moves: number[]) => moves.map((m) => formatMove(MOVES[m]!)).join(' ');

/** The shortest solutions, the most comfortable first, for a cube held with the cross at the bottom. */
export const solveCross = (held: State, count = 3): string[] => shortest(codeOf(held), 500).slice(0, count).map(write);

/** A random way to solve a cross that needs exactly this number of moves. */
export function randomCrossSolution(length: number): string {
  const codes = distances().byDistance[length]!;
  return write(shortest(codes[Math.floor(Math.random() * codes.length)]!, 1)[0]!);
}
