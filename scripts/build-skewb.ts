/**
 * Builds the skewb part of the library. The steps of the beginner method use algorithms searched here,
 * among those made of the sledgehammer, the hedgeslammer and turns of the whole puzzle. The advanced
 * cases come from SpeedCubeDB (scripts/speedcubedb.json), and the search fills in those it does not list.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { faceOf, formatAlg, invert, ORIENTATIONS, SOLVED, type State } from '../src/cube/engine.ts';
import { groupSkewb } from '../src/cube/groups.ts';
import { GOALS, solves, type Goal } from '../src/cube/goals.ts';
import { applySkewb, CENTRE_SLOTS, CORNER_SLOTS, holdBeforeSkewb, parseSkewb, simplifySkewb } from '../src/cube/skewb.ts';

const run = (state: State, alg: string) => applySkewb(state, parseSkewb(alg)!);
const HOLDS = ['y', "y'", 'y2'];
const TURNS = ORIENTATIONS.map((o) => (o === 'x2 y2' ? 'z2' : o)).filter(Boolean).map((alg) => {
  const held = run(SOLVED, alg);
  return { alg, name: SOLVED.map((i) => held.indexOf(i)) };
});
/** The puzzle turned as a whole, with colours renamed as if it had always been held so. */
const turned = (state: State, { alg, name }: (typeof TURNS)[number]) => run(state, alg).map((s) => name[s]!);

const TRIGGERS = ["R' F R F'", "F R' F' R", "F' L F L'", "L F' L' F"];
const TURN_COST = 4;
const turnCost = (alg: string) => (HOLDS.includes(alg) ? 1.5 : alg.includes(' ') ? 3.5 : 2);

interface Node {
  state: State;
  next: { to: Node; text: string; cost: number; turn: boolean }[];
}
const keyOf = (state: State) => state.join();
const nodes = new Map<string, Node>();
const node = (state: State): Node => {
  const key = keyOf(state);
  if (!nodes.has(key)) nodes.set(key, { state, next: [] });
  return nodes.get(key)!;
};
const cornersDone = (s: State) => CORNER_SLOTS.every((i) => s[i] === i);
for (const queue = [node(SOLVED)]; queue.length; ) {
  const from = queue.pop()!;
  if (from.next.length) continue;
  for (const text of TRIGGERS) from.next.push({ to: node(run(from.state, text)), text, cost: TURN_COST, turn: false });
  // Another face can only come on top once every corner is done.
  for (const t of TURNS) if (HOLDS.includes(t.alg) || cornersDone(from.state)) from.next.push({ to: node(turned(from.state, t)), text: t.alg, cost: turnCost(t.alg), turn: true });
  queue.push(...from.next.map((e) => e.to));
}

/** What is on top matters until everything is solved, so the puzzle then only turns around its vertical axis. */
const allowed = (goal: Goal, e: Node['next'][number]) => !e.turn || goal === 'skewb-solved' || HOLDS.includes(e.text);

/** How far each position is from the goal. Every step can be undone at the same cost. */
function distances(goal: Goal): Map<Node, number> {
  const all = [...nodes.values()];
  const usable = (e: Node['next'][number]) => allowed(goal, e);
  const far = new Map<Node, number>(all.filter((n) => solves(n.state, '', goal)).map((n) => [n, 0]));
  for (let changed = true; changed; ) {
    changed = false;
    for (const n of all)
      for (const e of n.next.filter(usable)) {
        const d = (far.get(e.to) ?? Infinity) + e.cost;
        if (d < (far.get(n) ?? Infinity)) {
          far.set(n, d);
          changed = true;
        }
      }
  }
  return far;
}

function algsFor(goal: Goal, start: Node, far: Map<Node, number>, more: number): { alg: string; cost: number }[] {
  const found = new Map<string, number>();
  const walk = (at: Node, path: string[], cost: number, afterTurn: boolean) => {
    if (far.get(at) === 0) return void (afterTurn || found.set(formatAlg(simplifySkewb(parseSkewb(path.join(' '))!)), cost));
    for (const e of at.next)
      if (allowed(goal, e) && !(e.turn && afterTurn) && cost + e.cost + far.get(e.to)! <= far.get(start)! + more) walk(e.to, [...path, e.text], cost + e.cost, e.turn);
  };
  walk(start, [], 0, false);
  return [...found].map(([alg, cost]) => ({ alg, cost }));
}

/** Whether every gesture is still whole. Two in a row can share a turn, which is shorter but hard to read and to learn. */
const isWhole = (alg: string) => groupSkewb(alg)!.every((g) => g.kind !== 'custom');
/** Whether the turns are one trigger, repeated from other sides. */
const isSingle = (alg: string) => new Set(alg.split(/ ?[xyz][2']? ?/).filter(Boolean)).size === 1 && TRIGGERS.includes(alg.split(/ ?[xyz][2']? ?/).find(Boolean)!);

interface Raw { id: string; name: string; group: string; algs: string[] }
/** Every way the goal can be missed, seen from the side that needs no turn before the best algorithm. */
function cases(goal: Goal, wanted: (s: State) => boolean, looks: (s: State) => string, name: (s: State, n: number) => [name: string, group: string], single = false): Raw[] {
  /** The right hand first, no turn before the algorithm, and with `single` the same gesture all along: it is easier to learn. */
  const rank = ({ alg, cost }: { alg: string; cost: number }) =>
    cost + (alg.includes('L') ? 0.2 : 0) + (alg.includes("F R'") ? 0.1 : 0) + (/^[xyz]/.test(alg) ? 0.5 : 0) - (single && isSingle(alg) ? 10 : 0);
  const ranked = (n: Node) =>
    algsFor(goal, n, far, single ? 6 : 2).filter(({ alg }) => isWhole(alg) && solves(n.state, alg, goal)).sort((a, b) => rank(a) - rank(b) || a.alg.localeCompare(b.alg));
  const far = distances(goal);
  const groups = new Map<string, Node[]>();
  const sides = [undefined, ...TURNS.filter((t) => HOLDS.includes(t.alg))];
  for (const n of nodes.values()) {
    if (n.state[31] !== 31 || GOALS[goal](n.state) || !wanted(n.state)) continue;
    const key = sides.map((t) => looks(t ? turned(n.state, t) : n.state)).sort()[0]!;
    groups.set(key, [...(groups.get(key) ?? []), n]);
  }
  const counts = new Map<string, number>();
  return [...groups.entries()].sort(([a], [b]) => (a < b ? -1 : 1)).map(([, list]) => {
    // Of the positions that look the same, and of the sides it can be seen from, the easiest to start with.
    const options = list.map((n) => ({ n, algs: ranked(n) })).sort((a, b) => rank(a.algs[0]!) - rank(b.algs[0]!) || a.algs[0]!.alg.localeCompare(b.algs[0]!.alg));
    const { n, algs } = options[0]!;
    const best = algs.slice(0, 4).map((a) => a.alg);
    const [, group] = name(n.state, 0);
    counts.set(group, (counts.get(group) ?? 0) + 1);
    const [text] = name(n.state, counts.get(group)!);
    return { id: `${goal}-${text.replace(/^skewb-/, '').replace(' ', '-')}`, name: text, group, algs: best };
  });
}

const up = (s: State) => CORNER_SLOTS.filter((i) => faceOf(s[i]!) === 'U').join();
const topHome = (s: State) => s[4] === 4;
const isPi = (s: State) => ![0, 2, 6, 8].some((i) => faceOf(s[i]!) === 'U');
const shape = (s: State) => (isPi(s) ? 'pi' : 'skewb-two');
const centres = (s: State) => CENTRE_SLOTS.map((i) => faceOf(s[i]!)).join('');
const wrong = (s: State) => CENTRE_SLOTS.filter((i) => s[i] !== i);
const kind = (s: State) => (wrong(s).length === 3 ? 'skewb-three' : wrong(s).length === 5 ? 'skewb-five' : 'skewb-swaps');

/** Which way three side centres have to go round, seen from above. */
const clockwise = (s: State) => {
  const ring = [22, 40, 49, 13].filter((i) => s[i] !== i);
  return s[ring[0]!] === ring[1];
};

const top = [
  ...cases('skewb-corners', () => true, up, (s) => [shape(s), 'skewb-corners'], true),
  ...cases('skewb-face', cornersDone, () => '', () => ['skewb-centre', 'skewb-centre'], true),
];
const sides = cases('skewb-solved', (s) => cornersDone(s) && topHome(s), centres, (s) => {
  if (wrong(s).length === 4) return [s[22] === 49 ? 'skewb-opposite' : 'skewb-neighbours', 'skewb-swaps'];
  return [`skewb-cycle-${clockwise(s) ? 'cw' : 'ccw'}`, 'skewb-three'];
}, true);
const face = cases('skewb-face', (s) => !cornersDone(s), (s) => `${up(s)}/${CENTRE_SLOTS.find((i) => faceOf(s[i]!) === 'U')}`, (s, n) => [`${shape(s)} ${n}`, shape(s)]);
const all = cases('skewb-solved', (s) => cornersDone(s) && !topHome(s), centres, (s, n) => [`${kind(s)} ${n}`, kind(s)]);

/* ---- The advanced cases, from SpeedCubeDB ---- */

const source = JSON.parse(readFileSync('scripts/speedcubedb.json', 'utf8'))['skewb-advanced'] as Record<string, Raw>;
/**
 * With S and H for the two gestures, the puzzle is held with the finished layer at the back. This is the
 * same algorithm as with letters, where a first turn (x) brings that layer to the front.
 */
const HELD_BACK: Record<string, string> = {
  S: "r' R r R'", H: "R r' R' r", x: 'y', "x'": "y'", x2: 'y2', y: 'x', "y'": "x'", y2: 'x2', z: "z'", "z'": 'z', z2: 'z2',
};
function read(alg: string): string | null {
  const text = /[SH]/.test(alg) ? `x ${alg.split(' ').map((m) => HELD_BACK[m] ?? m).join(' ')}` : alg;
  const moves = parseSkewb(text);
  // How to turn the layer to the side that faces the solver is left out: it is the case's own angle.
  return moves && formatAlg(simplifySkewb(moves)).replace(/^y[2']? /, '');
}
/** The case an algorithm solves, or null when it does not keep the finished layer. */
function caseOf(alg: string): State | null {
  const undo = invert(parseSkewb(alg)!);
  try {
    return applySkewb(applySkewb(SOLVED, holdBeforeSkewb(undo)), undo);
  } catch {
    return null;
  }
}
const fromAnySide = (state: State, alg: string) => ['', ...HOLDS].map((y) => `${y} ${alg}`).find((a) => solves(state, a, 'skewb-solved'));
/** The published algorithms that solve the same case, in their order. A few on the page solve another one. */
function agreed(algs: string[]): { state: State; algs: string[] } {
  const texts = algs.map(read).filter((a) => a !== null);
  const found = texts.flatMap((alg) => {
    const state = caseOf(alg);
    if (!state) return [];
    return [{ state, algs: [...new Set(texts.flatMap((a) => fromAnySide(state, a) ?? []).map((a) => formatAlg(simplifySkewb(parseSkewb(a)!))))] }];
  });
  return found.sort((a, b) => b.algs.length - a.algs.length)[0]!;
}
const listed = Object.entries(source).map(([id, c]) => ({ id, name: c.name, group: c.group, ...agreed(c.algs) }));
console.log('SpeedCubeDB:', listed.length, 'cases,', listed.reduce((n, c) => n + c.algs.length, 0), 'algorithms kept of', Object.values(source).flatMap((c) => c.algs).length);
const listedFor = (s: State) => listed.find((c) => fromAnySide(s, c.algs[0]!));

const LABELS: Record<string, string> = {
  swirl: 'Swirl', wat: 'Wat', x: 'X', 'horizontal-u': 'Horizontal U', 'vertical-u': 'Vertical U', o: 'O', z: 'Z', hz: 'H/Z', 'triple-sledge': 'Triple sledge',
};
const advanced = listed.filter((c) => !cornersDone(c.state)).map(({ id, name, group, algs }): Raw => {
  const [, corners, rest] = /^(pi|peanut)-(.+)$/.exec(group)!;
  return { id, name: `${corners === 'pi' ? 'Pi' : 'Peanut'} ${LABELS[rest!]} ${name}`, group: `skewb-${group}`, algs };
});
const unlisted = cases('skewb-solved', (s) => !GOALS['skewb-corners'](s) && !listedFor(s), (s) => s.join(), (s, n) => [`${shape(s)} ${n}`, `${shape(s)}-other`])
  .map((c) => ({ ...c, id: c.id.replace('skewb-solved', 'skewb-advanced-other'), name: `Pi + ${c.name.replace(/\D/g, '')}`, group: 'skewb-pi-other' }));

/** Those of SpeedCubeDB first, then ours, all from the angle of the first one. */
const centresWith = (c: Raw): Raw => {
  const theirs = listedFor(caseOf(c.algs[0]!)!);
  if (!theirs) return c;
  const ours = c.algs.flatMap((a) => fromAnySide(theirs.state, a) ?? []).map((a) => formatAlg(simplifySkewb(parseSkewb(a)!)));
  return { ...c, algs: [...new Set([...theirs.algs, ...ours])].slice(0, 4) };
};

const save = (name: string, list: Raw[]) => {
  writeFileSync(`src/algs/data/${name}.json`, `[\n${list.map((c) => `  ${JSON.stringify(c)}`).join(',\n')}\n]\n`);
  console.log(name, list.length);
  for (const c of list) console.log(' ', c.id, '|', c.algs.join(' | '));
};
save('skewb-top', top);
save('skewb-sides', sides);
save('skewb-face', face);
save('skewb-centres', all.sort((a, b) => a.group.localeCompare(b.group)).map(centresWith));
save('skewb-advanced', [...advanced, ...unlisted]);
