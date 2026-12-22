import type { Puzzle } from '../algs/catalog.ts';
import { faceOf, FACES, pieceSize, SLOTS, SOLVED, type Face, type State } from './engine.ts';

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

const isOdd = (order: number[]) => order.reduce((n, a, i) => n + order.slice(i + 1).filter((b) => b < a).length, 0) % 2 === 1;
const sum = (values: number[]) => values.reduce((a, b) => a + b, 0);

export type PaintError = 'missing' | 'piece' | 'double' | 'twist' | 'flip' | 'swap';
/** One colour per slot, named by the face it belongs to. Centres are not read. */
export type Paint = (Face | null)[];
export const usedSlots = (puzzle: Puzzle) => SOLVED.filter((i) => pieceSize(i) === 3 || (puzzle === '333' && pieceSize(i) === 2));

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
  const { corners, edges } = orbitsOf(state);
  if (sum(corners.orientation) % 3) return wrong('twist');
  if (sum(edges.orientation) % 2) return wrong('flip');
  if (puzzle === '333' && isOdd(corners.pieces) !== isOdd(edges.pieces)) return wrong('swap');
  return { state };
}
