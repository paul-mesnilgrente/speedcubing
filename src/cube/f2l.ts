import { apply, formatAlg, parseAlg, simplify, stateSolvedBy, type Move, type State } from './engine.ts';
import { asHeld } from './hold.ts';

/** Bottom sticker of the front right corner, and front sticker of the front right edge. */
const CORNER = 29;
const EDGE = 23;
const pairKey = (held: State) => `${held.indexOf(CORNER)},${held.indexOf(EDGE)}`;
const PAIRED = `${CORNER},${EDGE}`;
const SIDES = ['', 'y', "y'", 'y2'];
const AUF = ['', 'U', "U'", 'U2'];

const bottomEdges = [28, 30, 32, 34];
export const crossDone = (held: State) => bottomEdges.every((i) => held[i] === i);
/** For each way to look at the cube from the front right, whether the pair there is solved. */
const pairs = (held: State) => SIDES.map((y) => pairKey(asHeld(apply(held, y))) === PAIRED);
export const pairsDone = (held: State) => pairs(held).filter(Boolean).length;

/** Turning the cube and turning its top can be done in any order: "y2 U y' R" is just "y U R". */
function tidy(moves: Move[]): Move[] {
  const start = moves.findIndex((m) => m.family !== 'y' && m.family !== 'U');
  const lead = moves.slice(0, start);
  const only = (family: string) => simplify(lead.filter((m) => m.family === family));
  return simplify([...only('y'), ...only('U'), ...moves.slice(start)]);
}

export interface PairStep {
  alg: string;
  /** False for a step that only takes badly placed pieces out. */
  pair: boolean;
}

/**
 * An example of how to solve the four pairs with the user's own algorithms, once the cross is done.
 * It tries the pairs in every order and keeps the shortest, so it is good but not the best possible.
 */
export function solvePairs(held: State, algs: string[]): PairStep[] | null {
  if (!crossDone(held)) return null;
  const known = new Map<string, Move[]>();
  for (const alg of algs) {
    const state = stateSolvedBy(alg);
    // Keep only algorithms that leave the three other pairs alone.
    if (crossDone(state) && pairsDone(state) === 3) known.set(pairKey(state), parseAlg(alg)!);
  }

  let best: { cost: number; steps: PairStep[] } | null = null;
  const walk = (state: State, steps: PairStep[], cost: number, rescues: number) => {
    if (best && cost >= best.cost) return;
    const done = pairs(state);
    if (done.every(Boolean)) {
      best = { cost, steps };
      return;
    }
    const options: { moves: Move[]; pair: boolean }[] = [];
    SIDES.forEach((y, side) => {
      if (done[side]) return;
      for (const u of AUF) {
        const alg = known.get(pairKey(asHeld(apply(state, `${y} ${u}`))));
        if (alg) options.push({ moves: tidy([...parseAlg(`${y} ${u}`)!, ...alg]), pair: true });
      }
    });
    if (!options.length && rescues < 3) {
      SIDES.forEach((y, side) => {
        if (!done[side]) for (const u of AUF) options.push({ moves: simplify(parseAlg(`${y} ${u} R U R'`)!), pair: false });
      });
    }
    const costOf = (moves: Move[]) => moves.reduce((n, m) => n + (m.family === 'y' ? 1.5 : 1), 0);
    for (const o of options.sort((a, b) => costOf(a.moves) - costOf(b.moves))) {
      walk(asHeld(apply(state, o.moves)), [...steps, { alg: formatAlg(o.moves), pair: o.pair }], cost + costOf(o.moves), rescues + (o.pair ? 0 : 1));
    }
  };
  walk(held, [], 0, 0);
  return (best as { steps: PairStep[] } | null)?.steps ?? null;
}
