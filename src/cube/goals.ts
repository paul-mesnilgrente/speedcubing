import { apply, faceOf, invert, normalise, ORIENTATIONS, parseAlg, pieceSize, SLOTS, SOLVED, type State } from './engine.ts';

export type Goal = 'f2l' | 'eoll' | 'oll' | 'cpll' | 'pll' | '2x2-oll' | '2x2-solved';

const indices = SOLVED.map((i) => i);
const inLastLayer = (i: number) => SLOTS[i]!.pos[1] === 1;
const lower = indices.filter((i) => !inLastLayer(i));
const upper = indices.filter((i) => faceOf(i) === 'U');
const corners = indices.filter((i) => pieceSize(i) === 3);
const AUF = ['', 'U', 'U2', "U'"];

const matches = (state: State, slots: number[]) => slots.every((i) => state[i] === i);
const upToAuf = (state: State, slots: number[]) => AUF.some((u) => matches(apply(state, u), slots));

export const GOALS: Record<Goal, (s: State) => boolean> = {
  f2l: (s) => matches(s, lower),
  eoll: (s) => matches(s, lower) && upper.every((i) => pieceSize(i) !== 2 || faceOf(s[i]!) === 'U'),
  oll: (s) => matches(s, lower) && upper.every((i) => faceOf(s[i]!) === 'U'),
  cpll: (s) => GOALS.oll(s) && upToAuf(s, corners),
  pll: (s) => upToAuf(s, indices),
  '2x2-oll': (s) =>
    corners.every((i) => !['U', 'D'].includes(faceOf(i)) || faceOf(s[i]!) === faceOf(i)),
  '2x2-solved': (s) => upToAuf(s, corners),
};

/** Whether the algorithm takes the state to the goal, whatever way the cube ends up being held. */
export function solves(state: State, alg: string, goal: Goal): boolean {
  const end = apply(state, alg);
  // With no centres to go by, a 2x2 is done as soon as it is from any side.
  if (goal.startsWith('2x2')) return ORIENTATIONS.some((o) => GOALS[goal](apply(end, o)));
  return GOALS[goal](normalise(end));
}

export type AlgCheck = 'ok' | 'invalid' | 'wrong';

/** Checks an algorithm typed by the user, accepting any starting turn of the last layer. */
export function checkAlg(state: State, alg: string, goal: Goal): AlgCheck {
  const moves = parseAlg(alg);
  if (!moves?.length) return 'invalid';
  return AUF.some((u) => solves(apply(state, u), alg, goal)) ? 'ok' : 'wrong';
}

/** The turn of the last layer to do before the algorithm, or null if it does not solve the state. */
export const aufBefore = (state: State, alg: string, goal: Goal) =>
  AUF.find((u) => solves(apply(state, u), alg, goal)) ?? null;

export { invert };
