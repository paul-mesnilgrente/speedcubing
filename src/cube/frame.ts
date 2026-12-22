import { apply, faceOf, ORIENTATIONS, pieceSize, SLOTS, SOLVED, type Face, type State } from './engine.ts';

/** Slot of each face's centre. On a 2x2 the centres are not real, they only record how it is held. */
export const CENTRE: Record<Face, number> = { U: 4, R: 13, F: 22, D: 31, L: 40, B: 49 };

const turnsOf = (alg: string) => alg.split(' ').filter(Boolean).length;
// Shortest first, and z2 before x2: from the scrambling hold, z2 keeps green in front.
const HOLDS = ORIENTATIONS.map((o) => {
  const alg = o === 'x2 y2' ? 'z2' : o;
  const held = apply(SOLVED, alg);
  return { alg, held, name: SOLVED.map((i) => held.indexOf(i)) };
}).sort((a, b) => turnsOf(a.alg) - turnsOf(b.alg) || b.alg.localeCompare(a.alg));

const UPRIGHT = [CENTRE.U, CENTRE.F];
const holdBy = (state: State, slots: number[]) => HOLDS.find((h) => slots.every((i) => h.held[i] === state[i]))!;

/** The same position with colours renamed so that the centres are at home. The cube is not turned. */
export function view(state: State): State {
  const { name } = holdBy(state, UPRIGHT);
  return state.map((s) => name[s]!);
}

/** The corner that turning U, R and F never moves. */
const BACK_CORNER = SOLVED.filter((i) => SLOTS[i]!.pos.every((v) => v === -1));

/** As `view`, for a 2x2: colours are renamed so that the back, bottom, left corner is at home. */
export function view222(state: State): State {
  const { name } = holdBy(state, BACK_CORNER);
  return state.map((s, i) => (pieceSize(i) === 3 ? name[s]! : i));
}

export const isSolved = (state: State, size: 2 | 3): boolean =>
  size === 2 ? view222(state).every((s, i) => s === i) : view(state).every((s, i) => s === i);

/** Shortest way to turn the whole cube so that this colour is at the bottom. */
export const holdWithBottom = (state: State, colour: Face): string =>
  HOLDS.find((h) => faceOf(apply(state, h.alg)[CENTRE.D]!) === colour)!.alg;

/** How the cube is held, as the turn that takes the usual hold to this one. */
export const holdOf = (state: State): string => holdBy(state, UPRIGHT).alg;
export const hold222 = (state: State): string => holdBy(state, BACK_CORNER).alg;
