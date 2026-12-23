import { getSet, inSlot, type AlgCase, type PairSlot, type SetId } from '../algs/catalog.ts';
import { apply, faceOf, formatAlg, invert, parseAlg, pieceSize, simplify, SLOTS, SOLVED, stateSolvedBy, type Face, type Move, type State } from './engine.ts';
import { CENTRE, holdWithBottom, isSolved, view, view222 } from './frame.ts';
import { GOALS, solves, type Goal } from './goals.ts';
import { applySkewb, firstLayer, heldBy, isSkewbSolved, parseSkewb, simplifySkewb, viewByBottom } from './skewb.ts';

export type StepKind = 'cross' | 'pair' | 'eoll' | 'oll' | 'cpll' | 'pll' | 'face' | 'pbl' | 'auf'
  | 'layer' | 'corners' | 'centre' | 'centres';
export interface Step {
  kind: StepKind;
  moves: Move[];
  /** The library case this step uses, and the set to open it in. */
  caseId?: string;
  setId?: SetId;
  /** For a pair, the colours of its edge. */
  colours?: [Face, Face];
}
export type Choices = ReadonlyMap<string, string>;

const TURNS = ['', 'U', 'U2', "U'"];
const HOLDS = ['', 'y', "y'", 'y2'];
/** The slot that turning the whole cube this way brings to the front right. */
const SLOT_OF_HOLD: Record<string, PairSlot> = { y: 'br', "y'": 'fl', y2: 'bl' };
const parse = (alg: string) => parseAlg(alg)!;
const join = (...algs: string[]) => simplify(parse(algs.join(' ')));

/** Rough effort of doing these moves: turning the cube and the back face cost more. */
const effort = (moves: Move[]) =>
  moves.reduce((n, m) => n + ('xyz'.includes(m.family) ? 1.5 : 'BMESfb'.includes(m.family) ? 1.6 : 'DLF'.includes(m.family) ? 1.15 : 1), 0);

/** For each single turn: where it takes the sticker of each slot. */
const FACE_TURNS = ['R', 'U', 'F', 'L', 'D', 'B'].flatMap((f) => ['', "'", '2'].map((n) => f + n));
const TARGETS = FACE_TURNS.map((m) => {
  const after = apply(SOLVED, m);
  return SOLVED.map((i) => after.indexOf(i));
});

/* ---- Cross ---- */

const EDGE_SLOTS = SOLVED.filter((i) => pieceSize(i) === 2);
const edgeIndex = new Map(EDGE_SLOTS.map((s, i) => [s, i]));
const EDGE_TARGETS = TARGETS.map((t) => EDGE_SLOTS.map((s) => edgeIndex.get(t[s]!)!));
const CROSS = EDGE_SLOTS.filter((i) => faceOf(i) === 'D');
const crossKey = (at: number[]) => at.reduce((k, v) => k * 24 + v, 0);

let crossTable: Uint8Array | undefined;
/** Number of turns to the cross from every place its four edges can be, plus one. */
function crossDistances(): Uint8Array {
  if (crossTable) return crossTable;
  const table = new Uint8Array(24 ** 4);
  let frontier = [CROSS.map((s) => edgeIndex.get(s)!)];
  table[crossKey(frontier[0]!)] = 1;
  for (let depth = 2; frontier.length; depth++) {
    const next: number[][] = [];
    for (const at of frontier) {
      for (const t of EDGE_TARGETS) {
        const moved = [t[at[0]!]!, t[at[1]!]!, t[at[2]!]!, t[at[3]!]!];
        const key = crossKey(moved);
        if (table[key]) continue;
        table[key] = depth;
        next.push(moved);
      }
    }
    frontier = next;
  }
  return (crossTable = table);
}

/** The shortest crosses at the bottom, easiest to turn first. */
export function crosses(state: State, limit: number): Move[][] {
  const table = crossDistances();
  const v = view(state);
  const found: string[][] = [];
  const walk = (at: number[], path: string[]) => {
    const left = table[crossKey(at)]!;
    if (left === 1) return void found.push(path);
    EDGE_TARGETS.forEach((t, m) => {
      const moved = at.map((i) => t[i]!);
      if (table[crossKey(moved)] === left - 1 && found.length < 400) walk(moved, [...path, FACE_TURNS[m]!]);
    });
  };
  walk(CROSS.map((s) => edgeIndex.get(v.indexOf(s))!), []);
  return found.map((p) => parse(p.join(' '))).sort((a, b) => effort(a) - effort(b)).slice(0, limit);
}

/* ---- First two layers ---- */

const slotAt = (pos: number[], face: Face) =>
  SLOTS.findIndex((s, i) => faceOf(i) === face && s.pos.every((v, k) => v === pos[k]));
const CORNER = slotAt([1, -1, 1], 'D');
const EDGE = slotAt([1, 0, 1], 'F');
const pairKey = (v: State) => v.indexOf(CORNER) * 54 + v.indexOf(EDGE);
const SOLVED_PAIR = pairKey(SOLVED);

interface Insert {
  caseId: string;
  moves: Move[];
  cost: number;
}
/** For each way to hold the cube, the easiest algorithm for every place its front right pair can be. */
type Inserts = Map<number, Insert>[];

function insertsFor(choices: Choices): Inserts {
  const all: { key: number; caseId: string; alg: string }[] = [];
  for (const c of getSet('f2l')!.cases) {
    const chosen = choices.get(c.id);
    const plain = c.algs.filter((a) => !/[MESudfbl]/.test(a));
    for (const alg of chosen ? [chosen] : plain.length ? plain : [c.algs[0]!]) {
      for (const u of TURNS) all.push({ key: pairKey(stateSolvedBy(`${u} ${alg}`)), caseId: c.id, alg: `${u} ${alg}` });
    }
  }
  return HOLDS.map((hold) => {
    const best = new Map<number, Insert>();
    const add = (key: number, caseId: string, moves: Move[]) => {
      const cost = effort(moves);
      if (cost < (best.get(key)?.cost ?? Infinity)) best.set(key, { caseId, moves, cost });
    };
    for (const { key, caseId, alg } of all) add(key, caseId, join(hold, alg));
    // The same pair can also go in where it is, with the algorithms for its slot.
    const slot = SLOT_OF_HOLD[hold];
    if (slot) {
      const back = formatAlg(invert(hold));
      for (const c of getSet('f2l')!.cases) {
        const other = inSlot(c, slot);
        const chosen = choices.get(other.id);
        for (const alg of chosen ? [chosen] : other.algs.filter((a) => !/[MESudfbl]/.test(a))) {
          for (const u of TURNS) add(pairKey(stateSolvedBy(`${back} ${u} ${alg}`)), c.id, join(u, alg));
        }
      }
    }
    return best;
  });
}

/** For each way to hold the cube: the pair at the front right, and where every slot goes. */
const HELD = HOLDS.map((hold) => {
  const held = apply(SOLVED, hold);
  return { corner: held[CORNER]!, edge: held[EDGE]!, to: SOLVED.map((i) => held.indexOf(i)) };
});
const TAKE_OUT = HOLDS.map((hold) => TURNS.flatMap((u) => ["R U R'", "R U' R'"].map((t) => join(hold, u, t))));

interface Insertions {
  steps: Step[];
  state: State;
  cost: number;
}

/** The easiest way to insert the pairs, in any order. */
function firstTwoLayers(start: State, inserts: Inserts, limit: number): Insertions | null {
  let best: { steps: Step[]; cost: number } | null = null;
  // Colours are renamed after each step, so that the same tables work however the cube is held.
  const search = (state: State, steps: Step[], cost: number, before: Move[], taken: number) => {
    if (cost >= (best?.cost ?? limit)) return;
    const open = HELD.map(({ corner, edge, to }, hold) => ({ hold, key: to[state.indexOf(corner)]! * 54 + to[state.indexOf(edge)]! }))
      .filter((s) => s.key !== SOLVED_PAIR);
    if (!open.length) {
      best = { steps, cost };
      return;
    }
    const ready = open.flatMap(({ hold, key }) => inserts[hold]!.get(key) ?? []).sort((a, b) => a.cost - b.cost);
    for (const insert of ready) {
      const moves = before.length ? simplify([...before, ...insert.moves]) : insert.moves;
      const step: Step = { kind: 'pair', moves, caseId: insert.caseId, setId: 'f2l' };
      search(view(apply(state, insert.moves)), [...steps, step], cost + effort(moves) - effort(before), [], 0);
    }
    // Every remaining pair has a piece stuck in another slot: take one out.
    if (ready.length || taken === 2) return;
    for (const { hold } of open) {
      for (const moves of TAKE_OUT[hold]!) {
        const all = simplify([...before, ...moves]);
        search(view(apply(state, moves)), steps, cost + effort(all) - effort(before), all, taken + 1);
      }
    }
  };
  search(view(start), [], 0, [], 0);
  const found = best as { steps: Step[]; cost: number } | null;
  if (!found) return null;

  let state = start;
  const steps = found.steps.map((step): Step => {
    const open = openPairs(state);
    state = apply(state, step.moves);
    const left = openPairs(state).map(String);
    return { ...step, colours: open.find((pair) => !left.includes(String(pair))) };
  });
  return { steps, state, cost: found.cost };
}

/** The colours of the pairs still to do. */
const openPairs = (state: State) =>
  HOLDS.flatMap((hold): [Face, Face][] => {
    const held = apply(state, hold);
    return pairKey(view(held)) === SOLVED_PAIR ? [] : [[faceOf(held[CENTRE.F]!), faceOf(held[CENTRE.R]!)]];
  });

/* ---- Last layer ---- */

interface Stage {
  kind: StepKind;
  goal: Goal;
  setId: SetId;
  cases: AlgCase[];
}
const stage = (kind: StepKind, goal: Goal, setId: SetId, keep = (_: AlgCase) => true): Stage => ({
  kind, goal, setId, cases: getSet(setId)!.cases.filter(keep),
});
const LAST_LAYER: Record<'two' | 'four', Stage[]> = {
  two: [stage('oll', 'oll', 'oll'), stage('pll', 'pll', 'pll')],
  four: [
    stage('eoll', 'eoll', 'oll2', (c) => c.goal === 'eoll'), stage('oll', 'oll', 'oll2', (c) => c.goal === 'oll'),
    stage('cpll', 'cpll', 'pll2', (c) => c.goal === 'cpll'), stage('pll', 'pll', 'pll2', (c) => c.goal === 'pll'),
  ],
};

/** Turns the cube back upright when an algorithm ends with it tilted. */
const upright = (state: State, colour: Face) => join(holdWithBottom(state, colour));

function finish(state: State, steps: Step[], size: 2 | 3): Step[] {
  const u = TURNS.find((t) => isSolved(apply(state, t), size));
  if (u === undefined) throw new Error('No solution found');
  if (!u) return steps;
  const last = steps.at(-1);
  if (last?.caseId && last.kind !== 'pair') return [...steps.slice(0, -1), { ...last, moves: simplify([...last.moves, ...parse(u)]) }];
  return [...steps, { kind: 'auf', moves: parse(u) }];
}

function lastLayer(start: State, stages: Stage[], choices: Choices, bottom: Face): Step[] {
  let state = start;
  const steps: Step[] = [];
  for (const { kind, goal, setId, cases } of stages) {
    if (GOALS[goal](view(state))) continue;
    const [step] = TURNS.flatMap((u) => {
      const turned = view(apply(state, u));
      return cases.flatMap((c) => {
        const alg = choices.get(c.id) ?? c.algs[0]!;
        return solves(turned, alg, goal) ? [{ kind, setId, caseId: c.id, moves: join(u, alg) }] : [];
      });
    }).sort((a, b) => effort(a.moves) - effort(b.moves));
    if (!step) throw new Error(`No ${goal} case found`);
    step.moves = [...step.moves, ...upright(apply(state, step.moves), bottom)];
    state = apply(state, step.moves);
    steps.push(step);
  }
  return finish(state, steps, 3);
}

/* ---- Whole solutions ---- */

/** Cross, pairs, then the last layer in two or four steps, with the algorithms of the library. */
export function solveCfop(start: State, { colour, lastLayer: looks, choices }: { colour: Face; lastLayer: 'two' | 'four'; choices: Choices }): Step[] {
  if (isSolved(start, 3)) return [];
  const hold = parse(holdWithBottom(start, colour));
  const state = apply(start, hold);
  const inserts = insertsFor(choices);
  let best: Insertions | null = null;
  for (const cross of crosses(state, 6)) {
    const cost = effort(cross);
    const rest = firstTwoLayers(apply(state, cross), inserts, (best?.cost ?? Infinity) - cost);
    if (!rest) continue;
    const moves = [...hold, ...cross];
    best = { steps: moves.length ? [{ kind: 'cross', moves }, ...rest.steps] : rest.steps, state: rest.state, cost: cost + rest.cost };
  }
  if (!best) throw new Error('No solution found');
  return [...best.steps, ...lastLayer(best.state, LAST_LAYER[looks], choices, colour)];
}

const CORNER_SLOTS = SOLVED.filter((i) => pieceSize(i) === 3);
const DOWN = CORNER_SLOTS.filter((i) => faceOf(i) === 'D');
const faceKey = (at: number[]) => at.toSorted((a, b) => a - b).join();
let faceTable: Map<string, number> | undefined;
/** Number of turns to a face of one colour, from every place its four stickers can be. */
function faceDistances(): Map<string, number> {
  if (faceTable) return faceTable;
  const table = new Map([[faceKey(DOWN), 0]]);
  let frontier = [DOWN];
  for (let depth = 1; frontier.length; depth++) {
    const next: number[][] = [];
    for (const at of frontier) {
      for (const t of TARGETS) {
        const moved = at.map((i) => t[i]!);
        const key = faceKey(moved);
        if (table.has(key)) continue;
        table.set(key, depth);
        next.push(moved);
      }
    }
    frontier = next;
  }
  return (faceTable = table);
}

function firstFace(state: State): Move[] {
  const table = faceDistances();
  const v = view(state);
  let at = CORNER_SLOTS.filter((i) => faceOf(v[i]!) === 'D');
  const path: string[] = [];
  for (let left = table.get(faceKey(at))!; left > 0; left--) {
    // The turns are listed from the easiest to the hardest.
    const m = TARGETS.findIndex((t) => table.get(faceKey(at.map((i) => t[i]!))) === left - 1);
    at = at.map((i) => TARGETS[m]![i]!);
    path.push(FACE_TURNS[m]!);
  }
  return parse(path.join(' '));
}

/** Ortega: one face, the opposite face, then both layers at once. */
export function solveOrtega(start: State, { colour, choices }: { colour: Face; choices: Choices }): Step[] {
  if (isSolved(start, 2)) return [];
  const hold = parse(holdWithBottom(start, colour));
  let state = apply(start, hold);
  const steps: Step[] = [];
  const add = (step: Step) => {
    if (step.moves.length) steps.push(step);
  };
  const face = firstFace(state);
  state = apply(state, face);
  add({ kind: 'face', moves: [...hold, ...face] });

  if (!GOALS['2x2-oll'](view(state))) {
    const found = TURNS.flatMap((u) =>
      getSet('ortega-oll')!.cases.flatMap((c) => {
        const alg = choices.get(c.id) ?? c.algs[0]!;
        return solves(view(apply(state, u)), alg, '2x2-oll') ? [{ kind: 'oll' as const, setId: 'ortega-oll' as const, caseId: c.id, moves: join(u, alg) }] : [];
      }),
    ).sort((a, b) => effort(a.moves) - effort(b.moves))[0];
    if (!found) throw new Error('No case found');
    found.moves = [...found.moves, ...upright(apply(state, found.moves), colour)];
    state = apply(state, found.moves);
    add(found);
  }
  if (!GOALS['2x2-solved'](view222(state))) {
    const found = ['', 'z2'].flatMap((flip) => HOLDS.flatMap((y) => TURNS.flatMap((u) => {
      const before = [flip, y, u].join(' ');
      const turned = view222(apply(state, before));
      return getSet('ortega-pbl')!.cases.flatMap((c) => {
        const alg = choices.get(c.id) ?? c.algs[0]!;
        return solves(turned, alg, '2x2-solved') ? [{ kind: 'pbl' as const, setId: 'ortega-pbl' as const, caseId: c.id, moves: join(before, alg) }] : [];
      });
    }))).sort((a, b) => effort(a.moves) - effort(b.moves))[0];
    if (!found) throw new Error('No case found');
    state = apply(state, found.moves);
    add(found);
  }
  return finish(state, steps, 2);
}

/** The skewb: a first layer, the corners left, the centre on top, then those on the sides. */
export function solveSkewb(start: State, { colour, choices }: { colour: Face; choices: Choices }): Step[] {
  if (isSkewbSolved(start)) return [];
  const layer = firstLayer(start, colour);
  const steps: Step[] = [];
  // Turned to the right way from the start, so that the layer is built at the bottom.
  const first = layer.moves.length ? [...layer.hold, ...heldBy(layer.moves, layer.hold)] : layer.hold;
  if (layer.moves.length) steps.push({ kind: 'layer', moves: first });
  let state = applySkewb(start, first);
  let before = layer.moves.length ? [] : first;
  for (const [kind, setId, goal] of [['corners', 'skewb-top', 'skewb-corners'], ['centre', 'skewb-top', 'skewb-face'], ['centres', 'skewb-sides', 'skewb-solved']] as const) {
    if (solves(viewByBottom(state), '', goal)) continue;
    const found = HOLDS.flatMap((y) => {
      const turned = viewByBottom(applySkewb(state, parseSkewb(y)!));
      return getSet(setId)!.cases.filter((c) => c.goal === goal).flatMap((c) => {
        const alg = choices.get(c.id) ?? c.algs[0]!;
        return solves(turned, alg, goal) ? [{ kind, setId, caseId: c.id, moves: parseSkewb(`${y} ${alg}`)! }] : [];
      });
    }).sort((a, b) => effort(a.moves) - effort(b.moves))[0];
    if (!found) throw new Error('No case found');
    state = applySkewb(state, found.moves);
    // An algorithm can turn the puzzle over, so the first layer is brought back to the bottom for the next step.
    const upright = goal === 'skewb-solved' ? [] : parseSkewb(holdWithBottom(state, colour))!;
    state = applySkewb(state, upright);
    steps.push({ ...found, moves: simplifySkewb([...before, ...found.moves, ...upright]) });
    before = [];
  }
  return steps;
}

export const movesOf = (steps: { moves: Move[] }[]): Move[] => steps.flatMap((s) => s.moves);
export const turnsIn = (moves: Move[]) => moves.filter((m) => !'xyz'.includes(m.family)).length;
