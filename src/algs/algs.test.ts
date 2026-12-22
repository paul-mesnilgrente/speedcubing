import { describe, expect, it } from 'vitest';
import { apply, faceOf, parseAlg, pieceSize, SOLVED, stateSolvedBy, type State } from '../cube/engine.ts';
import { aufBefore, checkAlg, GOALS, solves } from '../cube/goals.ts';
import { ALL_CASES, getCase, inSlot, practiceSetup, SETS, setupFor, type AlgCase } from './catalog.ts';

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

describe('setups', () => {
  it('lead to the pictured case', () => {
    for (const c of ALL_CASES) {
      expect(aufBefore(apply(SOLVED, setupFor(c.algs[0]!, c.puzzle)), c.algs[0]!, c.goal), c.id).toBe('');
      for (let i = 0; i < 5; i++) {
        const state = apply(SOLVED, practiceSetup(c, c.algs[0]!, true));
        expect(aufBefore(state, c.algs[0]!, c.goal), c.id).not.toBeNull();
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
