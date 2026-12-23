import { describe, expect, it } from 'vitest';
import { apply, faceOf, parseAlg, pieceSize, SOLVED, stateSolvedBy, type State } from '../cube/engine.ts';
import { aufBefore, checkAlg, GOALS, solves, type Goal } from '../cube/goals.ts';
import { kitOf } from '../cube/kit.ts';
import { viewByBottom } from '../cube/skewb.ts';
import { ALL_CASES, getCase, getSet, inSlot, practiceSetup, SETS, setupFor, type AlgCase } from './catalog.ts';

const AUF = ['', 'U', 'U2', "U'"];
const relabels = ['', 'y', 'y2', "y'"].map((y) => {
  const names: number[] = [];
  apply(SOLVED, y).forEach((sticker, slot) => (names[sticker] = slot));
  return { y, names };
});
/** Same key for two states that a cuber sees as the same case from another side. */
function key(state: State, look: (sticker: number) => unknown, corners: boolean): string {
  const keys: string[] = [];
  for (const { y, names } of relabels)
    for (const pre of AUF) {
      const seen = apply(apply(state, pre), y).map((v) => names[v]!);
      for (const post of AUF) {
        const top = apply(SOLVED, post);
        keys.push(seen.map((v, i) => (corners && pieceSize(i) !== 3 ? '' : look(top[v]!))).join());
      }
    }
  return keys.sort()[0]!;
}
const same = (a: AlgCase, alg: string) => {
  const oll = a.goal === 'oll';
  const look = oll ? (v: number) => faceOf(v) === 'U' : (v: number) => v;
  return key(a.state, look, false) === key(stateSolvedBy(alg), look, false);
};

describe('algorithm library', () => {
  it('has every case of every set', () => {
    expect(Object.fromEntries(SETS.map((s) => [s.id, s.cases.length]))).toEqual({
      f2l: 41, oll2: 10, pll2: 6, pll: 21, oll: 57, 'ortega-oll': 7, 'ortega-pbl': 5, cll: 42, eg1: 43, eg2: 43,
      'skewb-top': 3, 'skewb-sides': 4, 'skewb-face': 10, 'skewb-centres': 16, 'skewb-advanced': 120,
    });
  });

  it.each(ALL_CASES.map((c) => [c.id, c] as const))('%s: every algorithm solves the pictured case', (_, c) => {
    expect(GOALS[c.goal](c.state)).toBe(false);
    for (const alg of c.algs) expect(solves(c.state, alg, c.goal), alg).toBe(true);
  });

  it('has F2L algorithms for every slot, for the same case turned round', () => {
    for (const c of SETS.find((s) => s.id === 'f2l')!.cases) {
      for (const [slot, turn] of [['fl', "y'"], ['bl', 'y2'], ['br', 'y']] as const) {
        const other = inSlot(c, slot);
        expect(solves(stateSolvedBy(`${turn} ${c.algs[0]}`), other.algs[0]!, 'f2l'), other.id).toBe(true);
        for (const alg of other.algs) expect(solves(other.state, alg, 'f2l'), `${other.id}: ${alg}`).toBe(true);
      }
    }
  });

  it('never lists the same case twice', () => {
    for (const id of ['f2l', 'oll', 'pll', 'cll']) {
      const { cases } = SETS.find((s) => s.id === id)!;
      const look = id === 'oll' ? (v: number) => faceOf(v) === 'U' : (v: number) => v;
      expect(new Set(cases.map((c) => key(c.state, look, id === 'cll'))).size, id).toBe(cases.length);
    }
  });

  // From solvethecube.com, J Perm and the speedsolving.com wiki, not from the library's own source.
  it.each([
    ['aa', "x L2 D2 L' U' L D2 L' U L'"], ['ab', "x R2 D2 R U R' D2 R U' R x'"],
    ['ga', "y R2 u R' U R' U' R u' R2 y' R' U R"], ['gb', "R' U' R y R2 u R' U R U' R u' R2"],
    ['gc', "y R2 u' R U' R U R' u R2 y R U' R'"], ['gd', "R U R' y' R2 u' R U' R' U R' u R2"],
    ['ja', "L' U' L F L' U' L U L F' L2 U L U"], ['jb', "R U R' F' R U R' U' R' F R2 U' R' U'"],
    ['ra', "L U2 L' U2 L F' L' U' L U L F L2 U"], ['rb', "R' U2 R U2 R' F R U R' U' R' F' R2 U'"],
    ['ua', "R2 U' R' U' R U R U R U' R"], ['ub', "R' U R' U' R' U' R' U R U R2"],
    ['y', "F R U' R' U' R U R' F' R U R' U' R' F R F'"], ['t', "R U R' U' R' F R2 U' R' U' R U R' F'"],
  ])('gives the usual name to the %s perm', (name, alg) => {
    expect(same(getCase(`3x3-pll-${name}`)!, alg)).toBe(true);
  });
  it.each([
    [1, "R U2 R2 F R F' U2 R' F R F'"], [8, "r' U' R U' R' U2 r"], [18, "F R U R' U y' R' U2 R' F R F'"],
    [21, "R U R' U R U' R' U R U2 R'"], [26, "R U2 R' U' R U' R'"], [31, "R' U' F U R U' R' F' R"],
    [44, "f R U R' U' f'"], [50, "R' F R2 B' R2 F' R2 B R'"], [57, "R U R' U' M' U R U' r'"],
  ])('gives the usual number to OLL %i', (n, alg) => {
    expect(same(getCase(`3x3-oll-${n}`)!, alg)).toBe(true);
  });
});

describe('the skewb', () => {
  const { apply } = kitOf('skewb');
  /** Every position left once the first layer is done, from the gestures that keep it. */
  const all = new Map([[SOLVED.join(), SOLVED]]);
  for (const queue = [SOLVED]; queue.length; ) {
    const s = queue.pop()!;
    for (const [y, back] of [['', ''], ['y', "y'"], ['y2', 'y2'], ["y'", 'y']]) {
      const next = apply(s, `${y} R' F R F' ${back}`);
      if (!all.has(next.join())) queue.push(next);
      all.set(next.join(), next);
    }
  }
  const covers = (set: string, goal: Goal, s: State) =>
    getSet(set)!.cases.filter((c) => c.goal === goal && ['', 'y', 'y2', "y'"].some((y) => solves(apply(s, y), c.algs[0]!, goal)));
  /** How many advanced cases show each position, seen from any side. Counted once: there are many of them. */
  const advanced = new Map<string, number>();
  for (const c of getSet('skewb-advanced')!.cases) {
    for (const seen of new Set(['', 'y', 'y2', "y'"].map((y) => viewByBottom(apply(c.state, y)).join()))) advanced.set(seen, (advanced.get(seen) ?? 0) + 1);
  }
  it('has an algorithm for every position, and only one case for each', () => {
    expect(all.size).toBe(540);
    for (const s of all.values()) {
      if (GOALS['skewb-solved'](s)) continue;
      const corners = GOALS['skewb-corners'](s);
      if (!corners) {
        expect(covers('skewb-top', 'skewb-corners', s)).toHaveLength(1);
        expect(covers('skewb-face', 'skewb-face', s)).toHaveLength(1);
        expect(advanced.get(s.join())).toBe(1);
      } else {
        expect(covers('skewb-centres', 'skewb-solved', s)).toHaveLength(1);
        if (GOALS['skewb-face'](s)) expect(covers('skewb-sides', 'skewb-solved', s)).toHaveLength(1);
        else expect(covers('skewb-top', 'skewb-face', s)).toHaveLength(1);
      }
    }
  });
  it('checks what the user types in its own notation', () => {
    const { state, goal } = getCase('skewb-corners-pi')!;
    expect(checkAlg(state, "R' F R F'", goal)).toBe('ok');
    expect(checkAlg(state, "F R' F' R", goal)).toBe('wrong');
    expect(checkAlg(state, "U R", goal)).toBe('invalid');
  });
});

describe('setups', () => {
  it('lead to the pictured case', () => {
    for (const c of ALL_CASES) {
      const { apply } = kitOf(c.puzzle);
      expect(aufBefore(apply(SOLVED, setupFor(c.algs[0]!, c.puzzle)), c.algs[0]!, c.goal), c.id).toBe('');
      for (let i = 0; i < 5; i++) {
        const state = apply(SOLVED, practiceSetup(c, c.algs[0]!, true));
        // A skewb can show up from any side, and has to be turned as a whole.
        const sides = c.puzzle === 'skewb' ? ['', 'y', 'y2', "y'"] : [''];
        expect(sides.some((y) => aufBefore(apply(state, y), c.algs[0]!, c.goal) !== null), c.id).toBe(true);
      }
    }
  });
});

describe('algorithms typed by the user', () => {
  it('may turn any face of a 2x2, which has no centres', () => {
    const swap = getCase('2x2-pbl-diagonal-diagonal')!;
    expect(checkAlg(swap.state, 'R2 B2 R2', swap.goal)).toBe('ok');
    expect(checkAlg(swap.state, 'R2 B2 L2', swap.goal)).toBe('ok');
    expect(checkAlg(swap.state, 'R2 U2 R2', swap.goal)).toBe('wrong');
  });
  const sune = getCase('3x3-oll-27')!;
  it('accepts one that works, from any angle and in any notation', () => {
    expect(checkAlg(sune.state, "(R U R' U) (R U2 R’)", 'oll')).toBe('ok');
    expect(checkAlg(sune.state, "y R U R' U R U2 R'", 'oll')).toBe('ok');
    expect(checkAlg(sune.state, "L' U2 L U L' U L", 'oll')).toBe('ok');
  });
  it('refuses the others', () => {
    expect(checkAlg(sune.state, "R U2 R' U' R U' R'", 'oll')).toBe('wrong');
    expect(checkAlg(sune.state, 'hello', 'oll')).toBe('invalid');
    expect(checkAlg(sune.state, '', 'oll')).toBe('invalid');
    expect(parseAlg("Rw U2' M")).toHaveLength(3);
  });
});
