import type { Puzzle } from '../algs/catalog.ts';
import { faceOf, FACES, pieceSize, SLOTS, SOLVED, type Face, type State } from './engine.ts';
import { applySkewb, CENTRE_SLOTS, parseSkewb, viewSkewb } from './skewb.ts';

const NAMES = {
  // Same order as cubing.js, so that positions can be handed to its solver.
  corners: ['UFR', 'URB', 'UBL', 'ULF', 'DRF', 'DFL', 'DLB', 'DBR'],
  edges: ['UF', 'UR', 'UB', 'UL', 'DF', 'DR', 'DB', 'DL', 'FR', 'FL', 'BR', 'BL'],
};
const NORMALS: Record<string, number[]> = Object.fromEntries(FACES.map((f, i) => [f, [...SLOTS[i * 9 + 4]!.normal]]));
/** The slots of a place, starting from the one its name starts with. */
const slotsOf = (name: string) => {
  const pos = [0, 1, 2].map((k) => [...name].reduce((n, f) => n + NORMALS[f]![k]!, 0));
  return [...name].map((f) => SLOTS.findIndex((s, i) => faceOf(i) === f && s.pos.every((v, k) => v === pos[k])));
};
const CORNERS = NAMES.corners.map(slotsOf);
const EDGES = NAMES.edges.map(slotsOf);

interface Orbit {
  pieces: number[];
  orientation: number[];
}
const orbit = (state: State, places: number[][]): Orbit => {
  const pieces: number[] = [];
  const orientation: number[] = [];
  for (const place of places) {
    const piece = places.findIndex((p) => p.includes(state[place[0]!]!));
    pieces.push(piece);
    // How far the piece's first sticker is from the first slot of the place.
    orientation.push((place.length - place.findIndex((s) => state[s] === places[piece]![0])) % place.length);
  }
  return { pieces, orientation };
};
/** Pieces and how they are twisted, for a position with its centres at home. */
export const orbitsOf = (state: State) => ({ corners: orbit(state, CORNERS), edges: orbit(state, EDGES) });

/* The corners of a skewb come in two groups of four, one inside the other, that never mix. */
const GROUPS = [0, 1].map((side) => CORNERS.filter((place) => SLOTS[place[0]!]!.pos.reduce((n, v) => n * v, 1) === (side ? 1 : -1)));
/** Where the corners of each group are, and how much they are twisted in all. */
const cornersKey = (state: State) =>
  GROUPS.map((places) => {
    const { pieces, orientation } = orbit(state, places);
    return pieces.includes(-1) ? 'mixed' : `${pieces.join('')}/${sum(orientation) % 3}`;
  });
let reachable: Set<string> | undefined;
/** What stops a skewb from being solved, if anything. Its turns link the places of each group to the twist of the other. */
function skewbProblem(state: State): PaintError | null {
  if (!reachable) {
    reachable = new Set([cornersKey(SOLVED).join()]);
    const turns = ['r', 'l', 'B', 'b'].map((t) => parseSkewb(t)!);
    for (const queue: State[] = [SOLVED]; queue.length; ) {
      const from = queue.pop()!;
      for (const turn of turns) {
        const to = applySkewb(from, turn);
        const key = cornersKey(to).join();
        if (reachable.has(key)) continue;
        reachable.add(key);
        queue.push(to);
      }
    }
  }
  const seen = viewSkewb(state);
  const key = cornersKey(seen);
  const centres = CENTRE_SLOTS.map((i) => seen[i]!);
  if (key.includes('mixed') || isOdd(centres)) return 'swap';
  if (reachable.has(key.join())) return null;
  const places = key.map((k) => k.split('/')[0]!);
  return [...reachable].some((r) => r.split(',').every((k, i) => k.startsWith(places[i]!))) ? 'twist' : 'swap';
}

const isOdd = (order: number[]) => order.reduce((n, a, i) => n + order.slice(i + 1).filter((b) => b < a).length, 0) % 2 === 1;
const sum = (values: number[]) => values.reduce((a, b) => a + b, 0);

export type PaintError = 'missing' | 'piece' | 'double' | 'twist' | 'flip' | 'swap';
/** One colour per slot, named by the face it belongs to. Centres are not read. */
export type Paint = (Face | null)[];
export const usedSlots = (puzzle: Puzzle) => SOLVED.filter((i) => pieceSize(i) === 3 || (puzzle === '333' && pieceSize(i) === 2) || (puzzle === 'skewb' && pieceSize(i) === 1));

/** The position a painted cube is in, or what is wrong with it. */
export function readPaint(paint: Paint, puzzle: Puzzle): { state: State } | { error: PaintError; slots: number[] } {
  const wrong = (error: PaintError, slots: number[] = []) => ({ error, slots });
  const empty = usedSlots(puzzle).filter((i) => !paint[i]);
  if (empty.length) return wrong('missing', empty);
  const state = [...SOLVED];
  const seen = new Map<number[], number[]>();
  for (const places of puzzle === '333' ? [CORNERS, EDGES] : [CORNERS]) {
    for (const place of places) {
      const colours = place.map((s) => paint[s]!);
      const n = place.length;
      // Corners read clockwise, so a mirrored corner matches no piece.
      const match = places.flatMap((home) => [...home.keys()].map((k) => ({ home, k })))
        .find(({ home, k }) => colours.every((c, i) => faceOf(home[(i + k) % n]!) === c));
      if (!match) return wrong('piece', place);
      const twin = seen.get(match.home);
      if (twin) return wrong('double', [...twin, ...place]);
      seen.set(match.home, place);
      place.forEach((s, i) => (state[s] = match.home[(i + match.k) % n]!));
    }
  }
  if (puzzle === 'skewb') {
    const centres = CENTRE_SLOTS.map((i) => ({ i, home: CENTRE_SLOTS.find((c) => faceOf(c) === paint[i])! }));
    for (const { i, home } of centres) {
      const twin = centres.find((c) => c.home === home && c.i !== i);
      if (twin) return wrong('double', [i, twin.i]);
      state[i] = home;
    }
    const problem = skewbProblem(state);
    return problem ? wrong(problem) : { state };
  }
  const { corners, edges } = orbitsOf(state);
  if (sum(corners.orientation) % 3) return wrong('twist');
  if (sum(edges.orientation) % 2) return wrong('flip');
  if (puzzle === '333' && isOdd(corners.pieces) !== isOdd(edges.pieces)) return wrong('swap');
  return { state };
}
