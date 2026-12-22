/**
 * Writes src/algs/data/*.json. Run with `npm run algs` after changing this file.
 *
 * scripts/speedcubedb.json holds the algorithms of SpeedCubeDB, most voted first, as published there
 * on 2026-12-22 and used with its author's permission. Case ids are ours: progress is saved under them.
 * Every algorithm is simulated before it is written, and src/algs/algs.test.ts checks it again.
 */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { formatAlg, parseAlg, simplify, stateSolvedBy } from '../src/cube/engine.ts';
import { aufBefore, solves, type Goal } from '../src/cube/goals.ts';

interface Case {
  id: string;
  name: string;
  group: string;
  algs: string[];
  /** For F2L, algorithms for the other slots: front left, back left, back right. */
  slots?: Record<string, string[]>;
}
type Source = Record<string, { name: string; group: string; algs?: string[]; slots?: string[][] }>;
const source = JSON.parse(readFileSync('scripts/speedcubedb.json', 'utf8')) as Record<string, Source>;

const HOLDS = ['', 'y', 'y2', "y'"];
const sizeOf = (goal: Goal) => (goal.startsWith('2x2') ? 2 : 3);
const core = (alg: string) => alg.replace(/^((U|y)[2']? )+/, '');
const tidy = (alg: string) => formatAlg(simplify(parseAlg(alg)!));

/** The algorithm with the turns to do first from this state, turning the whole cube only if needed. */
function startFrom(state: ReturnType<typeof stateSolvedBy>, alg: string, goal: Goal, holds: string[]): string | null {
  for (const hold of holds) {
    const auf = aufBefore(state, `${hold} ${alg}`, goal);
    if (auf !== null) return tidy(`${auf} ${hold} ${alg}`);
  }
  return null;
}

/** Puts every algorithm at the angle where the first one starts at once, and drops those that do not solve it. */
function align(algs: string[], goal: Goal): string[] {
  const main = core(tidy(algs[0]!));
  const state = stateSolvedBy(main, sizeOf(goal));
  const out: string[] = [];
  for (const alg of [main, ...algs.slice(1).map((a) => core(tidy(a)))]) {
    const text = startFrom(state, alg, goal, HOLDS);
    if (!text) console.warn(`dropped (${goal}): ${alg}`);
    else if (!out.some((o) => core(o) === core(text))) out.push(text);
  }
  if (out.some((alg) => !solves(state, alg, goal))) throw new Error(`Bad alignment: ${main}`);
  return out;
}

/** F2L cases keep the source's angle: a pair is not the same case from another side. */
function alignPair(slots: string[][]): Pick<Case, 'algs' | 'slots'> {
  const main = tidy(slots[0]![0]!);
  // The same pair with the whole cube turned, so that it belongs in the front left slot, and so on.
  const [fr, fl, bl, br] = ['', "y'", 'y2', 'y'].map((turn, i) => {
    const state = stateSolvedBy(`${turn} ${main}`);
    return [...new Set(slots[i]!.map((alg) => {
      const text = startFrom(state, alg, 'f2l', ['']);
      if (!text) throw new Error(`Does not solve ${main} in slot ${i}: ${alg}`);
      return text;
    }))];
  });
  return { algs: fr!, slots: { fl: fl!, bl: bl!, br: br! } };
}

const GOALS: Record<string, Goal> = {
  '3x3-f2l': 'f2l', '3x3-oll': 'oll', '3x3-pll': 'pll',
  '2x2-oll': '2x2-oll', '2x2-pbl': '2x2-solved', '2x2-cll': '2x2-solved', '2x2-eg1': '2x2-solved', '2x2-eg2': '2x2-solved',
};
const data: Record<string, Case[]> = Object.fromEntries(
  Object.entries(source).map(([set, cases]) => [set, Object.entries(cases).map(([id, { name, group, algs, slots }]) => ({
    id, name, group, ...(slots ? alignPair(slots) : { algs: align(algs!, GOALS[set]!) }),
  }))]),
);

/** Algorithms of a full case, for the steps of two-look methods. */
const algsOf = (set: string, ...ids: string[]) => ids.flatMap((id) => source[set]![`${set}-${id}`]!.algs!.slice(0, 2));
data['3x3-cpll'] = [
  { id: '3x3-cpll-adjacent', name: 'cpll-adjacent', group: 'corners', algs: align(algsOf('3x3-pll', 't', 'jb'), 'cpll') },
  { id: '3x3-cpll-diagonal', name: 'cpll-diagonal', group: 'corners', algs: align(algsOf('3x3-pll', 'y'), 'cpll') },
];

// Cases that SpeedCubeDB does not list in these sets. The usual edge algorithms are common knowledge,
// and those with the top already done were searched for this site.
data['3x3-eoll'] = [
  { id: '3x3-eoll-line', name: 'eoll-line', group: 'edges', algs: ["F R U R' U' F'", "R U R' U' M' U R U' r'"] },
  { id: '3x3-eoll-l-shape', name: 'eoll-l-shape', group: 'edges', algs: ["f R U R' U' f'", "F U R U' R' F'"] },
  { id: '3x3-eoll-dot', name: 'eoll-dot', group: 'edges', algs: ["F R U R' U' F' f R U R' U' f'"] },
].map((c) => ({ ...c, algs: align(c.algs, 'eoll') }));
const TOP_DONE: Record<string, string[][]> = {
  '2x2-cll': [["R U R' U' F' U F U2 R U R'", "R U' R' U2 F' U' F U R U' R'"], ["F2 U' R U' R' U F2 U R U R'", "R U' R' U' F2 U' R U R' U F2"]],
  '2x2-eg1': [["F' U R' U2 R U' F"], ["R2 U' R2 U2 F2 U' R2"], ["F' U R' U2 R U' F' R2 F2"]],
  '2x2-eg2': [['R2 F2 R2'], ["R U' R F2 R' U R'"], ["R' U2 R F U' R2 F U R' U R2"]],
};
for (const [set, cases] of Object.entries(TOP_DONE)) {
  data[set]!.unshift(...cases.map((algs, i) => ({
    id: `${set}-oriented-${i + 1}`, name: `oriented ${i + 1}`, group: 'oriented', algs: align(algs, '2x2-solved'),
  })));
}

mkdirSync('src/algs/data', { recursive: true });
for (const [name, cases] of Object.entries(data)) {
  writeFileSync(`src/algs/data/${name}.json`, `${JSON.stringify(cases, null, 1)}\n`);
  console.log(name, cases.length, 'cases,', cases.reduce((n, c) => n + c.algs.length + Object.values(c.slots ?? {}).flat().length, 0), 'algorithms');
}
