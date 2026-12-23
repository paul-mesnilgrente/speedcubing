import { formatAlg, holdBefore, invert, SOLVED, stateSolvedBy, type State } from '../cube/engine.ts';
import { aufBefore, type Goal } from '../cube/goals.ts';
import { kitOf } from '../cube/kit.ts';
import { holdBeforeSkewb } from '../cube/skewb.ts';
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
import skewbTop from './data/skewb-top.json' with { type: 'json' };
import skewbSides from './data/skewb-sides.json' with { type: 'json' };
import skewbFace from './data/skewb-face.json' with { type: 'json' };
import skewbCentres from './data/skewb-centres.json' with { type: 'json' };
import skewbAdvanced from './data/skewb-advanced.json' with { type: 'json' };

export type Puzzle = '333' | '222' | 'skewb';
export const PUZZLES: Puzzle[] = ['333', '222', 'skewb'];
export const PUZZLE_NAMES: Record<Puzzle, string> = { '333': '3x3', '222': '2x2', skewb: 'Skewb' };

export interface AlgCase {
  id: string;
  /** Shown as is, except for the names listed in the translations under "caseNames". */
  name: string;
  group: string;
  algs: string[];
  puzzle: Puzzle;
  goal: Goal;
  state: State;
  /** For F2L, the same case with the pair to insert in another slot. The case itself is for the front right one. */
  slots?: Record<OtherSlot, Pick<AlgCase, 'algs' | 'state'>>;
  /** Set by `inSlot`. */
  slot?: PairSlot;
}
export const PAIR_SLOTS = ['fr', 'fl', 'br', 'bl'] as const;
export type PairSlot = (typeof PAIR_SLOTS)[number];
type OtherSlot = Exclude<PairSlot, 'fr'>;
export type SetId = 'f2l' | 'oll2' | 'oll' | 'pll2' | 'pll' | 'ortega-oll' | 'ortega-pbl' | 'cll' | 'eg1' | 'eg2'
  | 'skewb-top' | 'skewb-sides' | 'skewb-face' | 'skewb-centres' | 'skewb-advanced';
export interface AlgSet {
  id: SetId;
  puzzle: Puzzle;
  cases: AlgCase[];
}

type Raw = { id: string; name: string; group: string; algs: string[]; slots?: Record<OtherSlot, string[]> }[];
/** Moves to do on a solved cube, last layer on top, so that `alg` is what solves it. */
export function setupFor(alg: string, puzzle: Puzzle): string {
  const { parse, simplify } = kitOf(puzzle);
  const undo = invertAlg(alg, puzzle);
  const hold = puzzle === 'skewb' ? holdBeforeSkewb(undo) : parse(holdBefore(alg, puzzle === '222' ? 2 : 3))!;
  return formatAlg(simplify([...hold, ...undo]));
}
const invertAlg = (alg: string, puzzle: Puzzle) => {
  const moves = kitOf(puzzle).parse(alg);
  if (!moves) throw new Error(`Invalid algorithm: ${alg}`);
  return invert(moves);
};
const solvedBy = (alg: string, puzzle: Puzzle): State =>
  puzzle === 'skewb' ? kitOf(puzzle).apply(SOLVED, setupFor(alg, puzzle)) : stateSolvedBy(alg, puzzle === '222' ? 2 : 3);
const load = (raw: Raw, puzzle: Puzzle, goal: Goal): AlgCase[] =>
  raw.map(({ slots, ...c }) => {
    const at = (algs: string[]) => ({ algs, state: solvedBy(algs[0]!, puzzle) });
    return { ...c, puzzle, goal, ...at(c.algs), ...(slots && { slots: { fl: at(slots.fl), bl: at(slots.bl), br: at(slots.br) } }) };
  });

/**
 * The case with its pair in another slot. It has its own id, under which the chosen algorithm is saved.
 * Progress and reviews stay with the case itself.
 */
export function inSlot(c: AlgCase, slot: PairSlot): AlgCase {
  if (slot === 'fr' || !c.slots) return c;
  return { ...c, ...c.slots[slot], id: `${c.id}@${slot}`, slots: undefined, slot };
}

/** Everyday names of the cases with the cross already done. */
const OLL_NAMES: Record<string, string> = {
  'OLL 21': 'H', 'OLL 22': 'Pi', 'OLL 23': 'U', 'OLL 24': 'T', 'OLL 25': 'L', 'OLL 26': 'Antisune', 'OLL 27': 'Sune',
};
const fullOll = load(
  oll.map((c) => (OLL_NAMES[c.name] ? { ...c, name: `${c.name} · ${OLL_NAMES[c.name]}` } : c)), '333', 'oll',
);
const fullPll = load(pll, '333', 'pll');
const skewbSideCases = load(skewbSides, 'skewb', 'skewb-solved');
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
  {
    id: 'skewb-top', puzzle: 'skewb',
    cases: skewbTop.flatMap((c) => load([c], 'skewb', c.id.startsWith('skewb-corners') ? 'skewb-corners' : 'skewb-face')),
  },
  { id: 'skewb-sides', puzzle: 'skewb', cases: skewbSideCases },
  { id: 'skewb-face', puzzle: 'skewb', cases: load(skewbFace, 'skewb', 'skewb-face') },
  { id: 'skewb-centres', puzzle: 'skewb', cases: [...skewbSideCases, ...load(skewbCentres, 'skewb', 'skewb-solved')] },
  { id: 'skewb-advanced', puzzle: 'skewb', cases: load(skewbAdvanced, 'skewb', 'skewb-solved') },
];
export const getSet = (id: string | undefined) => SETS.find((s) => s.id === id);
const byId = new Map(SETS.flatMap((s) => s.cases).map((c) => [c.id, c]));
export const getCase = (id: string | undefined) => (id ? byId.get(id) : undefined);
export const ALL_CASES = [...byId.values()];

/** The id that progress is saved under, whatever the slot. */
export const progressId = (c: AlgCase) => c.id.split('@')[0]!;

export const countTurns = (alg: string, puzzle: Puzzle) => (kitOf(puzzle).parse(alg) ?? []).filter((m) => !'xyz'.includes(m.family)).length;

const pickRandom = <T,>(items: T[]) => items[Math.floor(Math.random() * items.length)]!;

/**
 * A setup for practice. It avoids undoing the algorithm being practised when another one can be
 * used, and with `anyAngle` the case can show up from any side.
 */
export function practiceSetup(c: AlgCase, practised: string, anyAngle: boolean): string {
  const skewb = c.puzzle === 'skewb';
  // A skewb algorithm often turns the whole puzzle, and it cannot be seen from its side by turning one layer.
  const plain = skewb ? c.algs : c.algs.filter((a) => !/[xyzMSE]/.test(a));
  const others = plain.filter((a) => a !== practised);
  const alg = pickRandom(others.length ? others : plain.length ? plain : [practised]);
  const auf = aufBefore(c.state, alg, c.goal) ?? '';
  const end = anyAngle ? pickRandom(skewb ? ['', 'y', 'y2', "y'"] : ['', 'U', 'U2', "U'"]) : '';
  const { parse, simplify } = kitOf(c.puzzle);
  return formatAlg(simplify(parse(`${setupFor(`${auf} ${alg}`, c.puzzle)} ${end}`)!));
}
