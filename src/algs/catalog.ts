import { invert, formatAlg, ORIENTATIONS, parseAlg, apply, simplify, SOLVED, stateSolvedBy, type State } from '../cube/engine.ts';
import { aufBefore, type Goal } from '../cube/goals.ts';
import f2l from './data/3x3-f2l.json' with { type: 'json' };
import eoll from './data/3x3-eoll.json' with { type: 'json' };
import oll from './data/3x3-oll.json' with { type: 'json' };
import cpll from './data/3x3-cpll.json' with { type: 'json' };
import pll from './data/3x3-pll.json' with { type: 'json' };
import ortegaOll from './data/2x2-oll.json' with { type: 'json' };
import pbl from './data/2x2-pbl.json' with { type: 'json' };
import cll from './data/2x2-cll.json' with { type: 'json' };
import eg1 from './data/2x2-eg1.json' with { type: 'json' };
import eg2 from './data/2x2-eg2.json' with { type: 'json' };

export type Puzzle = '333' | '222';
export const PUZZLES: Puzzle[] = ['333', '222'];
export const PUZZLE_NAMES: Record<Puzzle, string> = { '333': '3x3', '222': '2x2' };

export interface AlgCase {
  id: string;
  /** Shown as is, except for the names listed in the translations under "caseNames". */
  name: string;
  group: string;
  algs: string[];
  puzzle: Puzzle;
  goal: Goal;
  state: State;
}
export type SetId = 'f2l' | 'oll2' | 'oll' | 'pll2' | 'pll' | 'ortega-oll' | 'ortega-pbl' | 'cll' | 'eg1' | 'eg2';
export interface AlgSet {
  id: SetId;
  puzzle: Puzzle;
  cases: AlgCase[];
}

type Raw = { id: string; name: string; group: string; algs: string[] }[];
const load = (raw: Raw, puzzle: Puzzle, goal: Goal): AlgCase[] =>
  raw.map((c) => ({ ...c, puzzle, goal, state: stateSolvedBy(c.algs[0]!) }));

/** Everyday names of the cases with the cross already done. */
const OLL_NAMES: Record<string, string> = {
  'OLL 21': 'H', 'OLL 22': 'Pi', 'OLL 23': 'U', 'OLL 24': 'T', 'OLL 25': 'L', 'OLL 26': 'Antisune', 'OLL 27': 'Sune',
};
const fullOll = load(
  oll.map((c) => (OLL_NAMES[c.name] ? { ...c, name: `${c.name} · ${OLL_NAMES[c.name]}` } : c)), '333', 'oll',
);
const fullPll = load(pll, '333', 'pll');
const pick = (cases: AlgCase[], ids: string[]) => ids.map((id) => cases.find((c) => c.id === id)!);

export const SETS: AlgSet[] = [
  { id: 'f2l', puzzle: '333', cases: load(f2l, '333', 'f2l') },
  {
    id: 'oll2', puzzle: '333',
    cases: [
      ...load(eoll, '333', 'eoll'),
      ...pick(fullOll, [27, 26, 21, 22, 24, 25, 23].map((n) => `3x3-oll-${n}`)),
    ],
  },
  {
    id: 'pll2', puzzle: '333',
    cases: [...load(cpll, '333', 'cpll'), ...pick(fullPll, ['ua', 'ub', 'h', 'z'].map((n) => `3x3-pll-${n}`))],
  },
  { id: 'pll', puzzle: '333', cases: [...fullPll].sort((a, b) => a.name.localeCompare(b.name)) },
  { id: 'oll', puzzle: '333', cases: fullOll },
  { id: 'ortega-oll', puzzle: '222', cases: load(ortegaOll, '222', '2x2-oll') },
  { id: 'ortega-pbl', puzzle: '222', cases: load(pbl, '222', '2x2-solved') },
  { id: 'cll', puzzle: '222', cases: load(cll, '222', '2x2-solved') },
  { id: 'eg1', puzzle: '222', cases: load(eg1, '222', '2x2-solved') },
  { id: 'eg2', puzzle: '222', cases: load(eg2, '222', '2x2-solved') },
];
export const getSet = (id: string | undefined) => SETS.find((s) => s.id === id);
const byId = new Map(SETS.flatMap((s) => s.cases).map((c) => [c.id, c]));
export const getCase = (id: string | undefined) => (id ? byId.get(id) : undefined);
export const ALL_CASES = [...byId.values()];

/** Sets whose 2x2 algorithms were searched by scripts/build-algs.ts, not collected from cubers. */
export const COMPUTED_SETS: SetId[] = ['cll', 'eg1', 'eg2'];

export const countTurns = (alg: string) => (parseAlg(alg) ?? []).filter((m) => !'xyz'.includes(m.family)).length;

/** Moves to do on a solved cube, last layer on top, so that `alg` is what solves it. */
export function setupFor(alg: string): string {
  const undo = invert(alg);
  const hold = ORIENTATIONS.find((o) => {
    const s = apply(apply(SOLVED, o), undo);
    return [4, 13, 22, 31, 40, 49].every((c) => s[c] === c);
  })!;
  return formatAlg(simplify([...(parseAlg(hold) ?? []), ...undo]));
}

const pickRandom = <T,>(items: T[]) => items[Math.floor(Math.random() * items.length)]!;

/**
 * A setup for practice. It avoids undoing the algorithm being practised when another one can be
 * used, and with `anyAngle` the case can show up from any side.
 */
export function practiceSetup(c: AlgCase, practised: string, anyAngle: boolean): string {
  const plain = c.algs.filter((a) => !/[xyzMSE]/.test(a));
  const others = plain.filter((a) => a !== practised);
  const alg = pickRandom(others.length ? others : plain.length ? plain : [practised]);
  const auf = aufBefore(c.state, alg, c.goal) ?? '';
  const end = anyAngle ? pickRandom(['', 'U', 'U2', "U'"]) : '';
  return formatAlg(simplify(parseAlg(`${setupFor(`${auf} ${alg}`)} ${end}`)!));
}
