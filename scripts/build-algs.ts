/**
 * Writes src/algs/data/*.json. Run with `npm run algs` after changing this file.
 *
 * 3x3 algorithms come from @moishy/algsets (MIT). 2x2 algorithms are searched here, by going
 * through every short R, U, F solution and keeping those that turn best.
 * Every algorithm is simulated before it is written, and src/algs/algs.test.ts checks it again.
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { eoll } from '@moishy/algsets/eoll';
import { f2lFr } from '@moishy/algsets/f2l';
import { oll } from '@moishy/algsets/oll';
import { pll } from '@moishy/algsets/pll';
import { formatAlg as formatSource } from '@moishy/cubing-core';
import {
  apply, formatAlg, parseAlg, pieceSize, simplify, SLOTS, SOLVED, stateSolvedBy,
  type Move, type State,
} from '../src/cube/engine.ts';
import { aufBefore, solves, type Goal } from '../src/cube/goals.ts';

interface Case {
  id: string;
  name: string;
  group: string;
  algs: string[];
}

const MAX_ALGS = 4;

const core = (alg: string) => alg.replace(/^([xyz][2']? )+|( [xyz][2']?)+$/g, '');
/** Leaves out the source's novelty algorithms, which nobody would drill. */
const practical = (alg: string) => !/[Ebd]/.test(alg) && parseAlg(alg)!.length <= 18;

/** Puts every algorithm at the same angle as the first one and drops those that do not solve it. */
function align(algs: string[], goal: Goal): string[] {
  // F2L cases are pictured as the source shows them, others so that the algorithm starts at once.
  const main = goal === 'f2l' ? algs[0]! : algs[0]!.replace(/^(U[2']? )+/, '');
  const state = stateSolvedBy(main);
  const out: string[] = [];
  for (const alg of [main, ...algs.filter(practical)]) {
    const auf = aufBefore(state, alg, goal);
    if (auf === null) {
      console.warn(`dropped (${goal}): ${alg}`);
      continue;
    }
    const text = formatAlg(simplify(parseAlg(`${auf} ${alg}`)!));
    if (!solves(state, text, goal)) throw new Error(`Bad alignment: ${text}`);
    if (!out.some((o) => core(o) === core(text))) out.push(text);
  }
  return out.slice(0, MAX_ALGS);
}

/** The most widely taught algorithm goes first where the source lists another one. */
const PREFERRED: Record<string, string> = {
  'oll-2': "F R U R' U' F' f R U R' U' f'",
  'oll-3': "f R U R' U' f' U' F R U R' U' F'",
  'oll-4': "f R U R' U' f' U F R U R' U' F'",
  'oll-11': "r U R' U R' F R F' R U2 r'",
  'oll-18': "r U R' U R U2 r2 U' R U' R' U2 r",
  'oll-19': "r' R U R U R' U' r R2 F R F'",
  'oll-30': "F R' F R2 U' R' U' R U R' F2",
  'oll-37': "F R' F' R U R U' R'",
  'oll-21': "R U R' U R U' R' U R U2 R'",
  'oll-22': "R U2 R2 U' R2 U' R2 U2 R",
  'oll-23': "R2 D R' U2 R D' R' U2 R'",
  'oll-24': "r U R' U' r' F R F'",
  'oll-25': "F' r U R' U' r' F R",
  'oll-26': "R U2 R' U' R U' R'",
  'oll-27': "R U R' U R U2 R'",
  'pll-aa': "x R' U R' D2 R U' R' D2 R2 x'",
  'pll-ab': "x R2 D2 R U R' D2 R U' R x'",
  'pll-e': "x' R U' R' D R U R' D' R U R' D R U' R' D' x",
  'pll-f': "R' U' F' R U R' U' R' F R2 U' R' U' R U R' U R",
  'pll-ga': "R2 U R' U R' U' R U' R2 D U' R' U R D'",
  'pll-gb': "R' U' R U D' R2 U R' U R U' R U' R2 D",
  'pll-gc': "R2 U' R U' R U R' U R2 D' U R U' R' D",
  'pll-gd': "R U R' U' D R2 U' R U' R' U R' U R2 D'",
  'pll-h': "M2 U M2 U2 M2 U M2",
  'pll-ja': "x R2 F R F' R U2 r' U r U2 x'",
  'pll-jb': "R U R' F' R U R' U' R' F R2 U' R'",
  'pll-na': "R U R' U R U R' F' R U R' U' R' F R2 U' R' U2 R U' R'",
  'pll-nb': "R' U R U' R' F' U' F R U R' F R' F' R U' R",
  'pll-ra': "R U' R' U' R U R D R' U' R D' R' U2 R'",
  'pll-rb': "R2 F R U R U' R' F' R U2 R' U2 R",
  'pll-t': "R U R' U' R' F R2 U' R' U' R U R' F'",
  'pll-ua': "M2 U M U2 M' U M2",
  'pll-ub': "M2 U' M U2 M' U' M2",
  'pll-v': "R' U R' U' R D' R' D R' U D' R2 U' R2 D R2",
  'pll-y': "F R U' R' U' R U R' F' R U R' U' R' F R F'",
  'pll-z': "M' U M2 U M2 U M' U2 M2",
};

/**
 * The source swaps the names of these mirror or inverse pairs. Speedsolving.com, J Perm and
 * CubeSkills all use the names we keep here. It also calls the Y perm "U".
 */
const RENAMED: Record<string, string> = {
  aa: 'ab', ab: 'aa', ua: 'ub', ub: 'ua', ga: 'gb', gb: 'ga', gc: 'gd', gd: 'gc', u: 'y',
};

interface SourceCase {
  id: string;
  name?: string;
  subset?: string;
  algs: { moves: unknown }[];
}
const sourceAlgs = (c: SourceCase) =>
  c.algs.map((a) => formatSource(a.moves as never));

function convert(cases: readonly unknown[], goal: Goal, map: (c: SourceCase) => Omit<Case, 'algs'>) {
  return (cases as SourceCase[]).map((c) => {
    const info = map(c);
    const first = PREFERRED[info.id.replace('3x3-', '')];
    return { ...info, algs: align([...(first ? [first] : []), ...sourceAlgs(c)], goal) };
  });
}

const cap = (s: string) => s[0]!.toUpperCase() + s.slice(1);

const data: Record<string, Case[]> = {
  '3x3-f2l': convert(f2lFr.cases, 'f2l', (c) => ({
    id: `3x3-${c.id}`, name: c.name!, group: c.subset!.toLowerCase().replaceAll(' ', '-'),
  })),
  '3x3-eoll': convert(eoll.cases, 'eoll', (c) => ({
    id: `3x3-eoll-${c.id}`, name: `eoll-${c.id}`, group: 'edges',
  })),
  '3x3-oll': convert(oll.cases, 'oll', (c) => ({
    id: `3x3-${c.id}`, name: c.name!, group: c.subset!,
  })),
  '3x3-cpll': [
    { id: '3x3-cpll-adjacent', name: 'cpll-adjacent', group: 'corners', algs: [PREFERRED['pll-t']!, PREFERRED['pll-jb']!] },
    { id: '3x3-cpll-diagonal', name: 'cpll-diagonal', group: 'corners', algs: [PREFERRED['pll-y']!] },
  ].map((c) => ({ ...c, algs: align(c.algs, 'cpll') })),
  '3x3-pll': convert(pll.cases, 'pll', (c) => {
    const source = c.id.toLowerCase();
    const id = RENAMED[source] ?? source;
    return { id: `3x3-pll-${id}`, name: `${cap(id)} perm`, group: c.subset! };
  }),
};

/* ---------- 2x2 ---------- */

// Corner slots, as triples of sticker slots, with the U or D sticker first and then clockwise.
const CORNERS = [
  [8, 9, 20], [6, 18, 38], [0, 36, 47], [2, 45, 11], [29, 26, 15], [27, 44, 24], [33, 53, 42], [35, 17, 51],
] as const;
const DBL = 6;
for (const c of CORNERS) {
  const p = SLOTS[c[0]]!.pos.join();
  if (c.some((s) => SLOTS[s]!.pos.join() !== p)) throw new Error('Bad corner table');
}

interface Cubie {
  p: number[];
  o: number[];
}
function toCubie(s: State): Cubie {
  const p: number[] = [];
  const o: number[] = [];
  for (const slot of CORNERS) {
    const stickers = slot.map((i) => s[i]!);
    const piece = CORNERS.findIndex((c) => c.includes(stickers[0] as never));
    p.push(piece);
    o.push(stickers.findIndex((st) => st === CORNERS[piece]![0]));
  }
  return { p, o };
}
const GENS = ['R', 'U', 'F'].flatMap((family) => [1, 2, 3].map((amount) => ({ family, amount }) as Move));
const GEN_CUBIES = GENS.map((m) => toCubie(apply(SOLVED, [m])));

// Index of a state with the DBL corner home: 7! permutations by 3^6 twists.
const OTHERS = [0, 1, 2, 3, 4, 5, 7];
function rankPerm(p: number[]): number {
  let r = 0;
  for (let i = 0; i < 7; i++) {
    let smaller = 0;
    for (let j = i + 1; j < 7; j++) if (p[OTHERS[j]!]! < p[OTHERS[i]!]!) smaller++;
    r = r * (7 - i) + smaller;
  }
  return r;
}
function unrankPerm(r: number): number[] {
  const digits: number[] = [];
  for (let i = 1; i <= 7; i++) {
    digits.unshift(r % i);
    r = Math.floor(r / i);
  }
  const left = [...OTHERS];
  const p = Array(8).fill(DBL);
  digits.forEach((d, i) => (p[OTHERS[i]!] = left.splice(d, 1)[0]!));
  return p;
}
const rankTwist = (o: number[]) => OTHERS.slice(0, 6).reduce((r, i) => r * 3 + o[i]!, 0);
function unrankTwist(r: number): number[] {
  const o = Array(8).fill(0);
  let sum = 0;
  for (let i = 5; i >= 0; i--) {
    o[OTHERS[i]!] = r % 3;
    sum += r % 3;
    r = Math.floor(r / 3);
  }
  o[7] = (3 - (sum % 3)) % 3;
  return o;
}

const permMove = GEN_CUBIES.map((g) =>
  Int32Array.from({ length: 5040 }, (_, r) => {
    const p = unrankPerm(r);
    return rankPerm(g.p.map((from) => p[from]!));
  }),
);
const twistMove = GEN_CUBIES.map((g) =>
  Int32Array.from({ length: 729 }, (_, r) => {
    const o = unrankTwist(r);
    return rankTwist(g.p.map((from, i) => (o[from]! + g.o[i]!) % 3));
  }),
);
const indexOf = (s: State) => {
  const c = toCubie(s);
  if (c.p[DBL] !== DBL || c.o[DBL] !== 0) throw new Error('DBL is not home');
  return rankPerm(c.p) * 729 + rankTwist(c.o);
};

/** Distance in turns from every state to the closest goal state. */
function distances(goals: number[]): Int8Array {
  const dist = new Int8Array(5040 * 729).fill(-1);
  let frontier = goals;
  for (const g of goals) dist[g] = 0;
  for (let d = 1; frontier.length; d++) {
    const next: number[] = [];
    for (const i of frontier) {
      const p = Math.floor(i / 729);
      const t = i % 729;
      for (let m = 0; m < 9; m++) {
        const j = permMove[m]![p]! * 729 + twistMove[m]![t]!;
        if (dist[j] === -1) {
          dist[j] = d;
          next.push(j);
        }
      }
    }
    frontier = next;
  }
  return dist;
}

function solutions(start: number, dist: Int8Array, extra: number): Move[][] {
  const out: Move[][] = [];
  const path: number[] = [];
  const visit = (i: number, left: number, last: number) => {
    if (dist[i]! > left) return;
    if (dist[i] === 0) {
      out.push(path.map((m) => GENS[m]!));
      return;
    }
    const p = Math.floor(i / 729);
    const t = i % 729;
    for (let m = 0; m < 9; m++) {
      const face = Math.floor(m / 3);
      if (face === last) continue;
      path.push(m);
      visit(permMove[m]![p]! * 729 + twistMove[m]![t]!, left - 1, face);
      path.pop();
    }
  };
  visit(start, dist[start]! + extra, -1);
  return out;
}

/** Lower is better: short, few F turns and half turns, right wrist never far from its rest position. */
function effort(alg: Move[]): number {
  const cost = (start: number) => {
    let total = start === 0 ? 0 : 0.4;
    let wrist = start;
    for (const { family, amount } of alg) {
      if (family === 'U') total += amount === 2 ? 1.35 : 0.9;
      else if (family === 'F') total += (amount === 2 ? 2.3 : 1.5) + (wrist === 0 ? 0 : 0.5);
      else {
        total += amount === 2 ? 1.4 : 1;
        const options = amount === 2 ? [wrist + 2, wrist - 2] : [wrist + (amount === 1 ? 1 : -1)];
        const next = options.find((w) => Math.abs(w) <= 1) ?? options.find((w) => w === 2);
        if (next === undefined) total += 1.5;
        wrist = next ?? 0;
      }
    }
    return total;
  };
  return Math.min(cost(0), cost(1), cost(-1));
}

const cornerSlots = SOLVED.filter((i) => pieceSize(i) === 3);
const AUF = ['', 'U', 'U2', "U'"];
const layerTurns = ['', 'U', 'U2', "U'"].flatMap((u) => ['', 'D', 'D2', "D'"].map((d) => `${u} ${d}`.trim()));
const relabels = layerTurns.map((t) => apply(SOLVED, t));

/**
 * Same key for states that differ only by turns of the U and D layers. That includes looking at
 * the cube from another side, which turns both layers and renames the colours.
 */
function classKey(s: State): string {
  let best = '';
  for (const t of layerTurns) {
    const pre = apply(s, t);
    for (const names of relabels) {
      const key = String.fromCharCode(...cornerSlots.map((i) => 48 + names[pre[i]!]!));
      if (!best || key < best) best = key;
    }
  }
  return best;
}

const GROUPS: Record<string, string> = {
  sune: "R U R' U R U2 R'", antisune: "R U2 R' U' R U' R'", pi: "F R U R' U' R U R' U' F'",
  u: "F R U R' U' F'", t: "R U R' U' R' F R F'", l: "F R' F' R U R U' R'", h: "R2 U2 R U2 R2",
};
const ORDER = ['oriented', 'sune', 'antisune', 'u', 't', 'l', 'pi', 'h'];
/** Where the U colour shows on the top corners, whatever the angle. */
function twistKey(s: State): string {
  const c = toCubie(s);
  const o = c.o.slice(0, 4);
  return [0, 1, 2, 3].map((k) => [...o.slice(k), ...o.slice(0, k)].join('')).sort()[0]!;
}
const groupByTwist = new Map([
  ['0000', 'oriented'],
  ...Object.entries(GROUPS).map(([g, alg]) => [twistKey(stateSolvedBy(alg)), g] as const),
]);
if (groupByTwist.size !== 8) throw new Error('Twist groups overlap');

function toState(c: Cubie): State {
  const s = [...SOLVED];
  CORNERS.forEach((slot, i) =>
    slot.forEach((sticker, k) => {
      s[sticker] = CORNERS[c.p[i]!]![(k - c.o[i]! + 3) % 3]!;
    }),
  );
  return s;
}

const permutations = (items: number[]): number[][] =>
  items.length < 2 ? [items] : items.flatMap((x) => permutations(items.filter((y) => y !== x)).map((r) => [x, ...r]));

const BOTTOM = { cll: 'solved', eg1: 'adjacent', eg2: 'diagonal' } as const;
type Bottom = (typeof BOTTOM)[keyof typeof BOTTOM];
/** p holds the pieces of one layer, going round it. */
function layerKind(p: number[]): Bottom {
  const step = (i: number) => (p[(i + 1) % 4]! - p[i]! + 4) % 4;
  const good = [0, 1, 2, 3].filter((i) => step(i) === 1).length;
  return good === 4 ? 'solved' : good === 1 ? 'adjacent' : 'diagonal';
}

const goalDistances = distances(AUF.map((u) => indexOf(apply(SOLVED, u))));

function search(id: 'cll' | 'eg1' | 'eg2'): Case[] {
  const classes = new Map<string, State[]>();
  for (const bottom of permutations([4, 5, 7])) {
    const lower = [bottom[0]!, bottom[1]!, DBL, bottom[2]!];
    if (layerKind(lower) !== BOTTOM[id]) continue;
    for (const top of permutations([0, 1, 2, 3])) {
      for (let t = 0; t < 27; t++) {
        const twist = [t % 3, Math.floor(t / 3) % 3, Math.floor(t / 9)];
        const last = (9 - twist[0]! - twist[1]! - twist[2]!) % 3;
        const s = toState({ p: [...top, ...lower], o: [...twist, last, 0, 0, 0, 0] });
        const key = classKey(s);
        if (!classes.has(key)) classes.set(key, []);
        classes.get(key)!.push(s);
      }
    }
  }
  const found = [...classes.values()].flatMap((states) => {
    if (id === 'cll' && states.some((s) => goalDistances[indexOf(s)] === 0)) return [];
    const best = states
      .flatMap((s) => solutions(indexOf(s), goalDistances, 2).map((alg) => ({ s, alg, cost: effort(alg) })))
      .filter(({ alg }) => alg[0]!.family !== 'U' && alg.at(-1)!.family !== 'U')
      .sort((a, b) => a.cost - b.cost || formatAlg(a.alg).localeCompare(formatAlg(b.alg)));
    const { s } = best[0]!;
    const algs = align(best.slice(0, 60).map((b) => formatAlg(b.alg)).filter((alg) => aufBefore(s, alg, '2x2-solved') !== null), '2x2-solved');
    return [{ group: groupByTwist.get(twistKey(s))!, algs: algs.slice(0, 3), cost: best[0]!.cost }];
  });
  found.sort((a, b) => ORDER.indexOf(a.group) - ORDER.indexOf(b.group) || a.cost - b.cost);
  const counts: Record<string, number> = {};
  return found.map(({ group, algs }) => {
    const n = (counts[group] = (counts[group] ?? 0) + 1);
    return { id: `2x2-${id}-${group}-${n}`, name: `${group} ${n}`, group, algs };
  });
}

data['2x2-oll'] = Object.entries({
  sune: [GROUPS.sune!], antisune: [GROUPS.antisune!], h: ["R2 U2 R U2 R2"], u: [GROUPS.u!],
  t: [GROUPS.t!], l: [GROUPS.l!, "F R U' R' U' R U R' F'"], pi: [GROUPS.pi!, "R U2 R2 U' R2 U' R2 U2 R"],
}).map(([group, algs]) => ({ id: `2x2-oll-${group}`, name: group, group: 'ortega-oll', algs: align(algs, '2x2-oll') }));

const pbl = [
  [PREFERRED['pll-jb']!, "R' F R' F2 R U' R' F2 R2"],
  [PREFERRED['pll-y']!],
  ["R2 U' R2 U2 F2 U' R2"],
  ['R2 F2 R2'],
  ["R U' R F2 R' U R'"],
];
data['2x2-pbl'] = pbl.map((algs) => {
  const { p } = toCubie(stateSolvedBy(algs[0]!));
  const name = `${layerKind(p.slice(0, 4))}-${layerKind(p.slice(4))}`;
  return { id: `2x2-pbl-${name}`, name, group: 'ortega-pbl', algs: align(algs, '2x2-solved') };
});

for (const id of ['cll', 'eg1', 'eg2'] as const) data[`2x2-${id}`] = search(id);

mkdirSync('src/algs/data', { recursive: true });
for (const [name, cases] of Object.entries(data)) {
  writeFileSync(`src/algs/data/${name}.json`, `${JSON.stringify(cases, null, 1)}\n`);
  const counts = new Map<string, number>();
  for (const c of cases) counts.set(c.group, (counts.get(c.group) ?? 0) + 1);
  console.log(name, cases.length, JSON.stringify([...counts]));
}
