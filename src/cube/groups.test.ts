import { describe, expect, it } from 'vitest';
import { ALL_CASES, inSlot, PAIR_SLOTS } from '../algs/catalog.ts';
import { apply, invert, parseAlg, SOLVED } from './engine.ts';
import { groupAlg } from './groups.ts';

const SIGNS = { setup: '()', basic: '[]', custom: '**', rotation: '', top: '' };
const read = (alg: string, pair = false) =>
  groupAlg(alg, pair)!.map((g) => `${SIGNS[g.kind][0] ?? ''}${g.moves.join(' ')}${SIGNS[g.kind][1] ?? ''}`).join(' ');

const everyAlg = ALL_CASES.flatMap((c) =>
  (c.slots ? PAIR_SLOTS.map((s) => inSlot(c, s)) : [c]).flatMap((v) => v.algs.map((alg) => ({ alg, pair: c.goal === 'f2l' }))));

describe('groups of an algorithm', () => {
  it('keep every move, in order, and can be pasted back with their signs', () => {
    for (const { alg, pair } of everyAlg) {
      expect(groupAlg(alg, pair)!.flatMap((g) => g.moves).join(' '), alg).toBe(alg);
      expect(parseAlg(read(alg, pair).replaceAll('*', '')), alg).toEqual(parseAlg(alg));
    }
  });
  it('undo every set-up around a basic move', () => {
    for (const { alg, pair } of everyAlg.filter((a) => !a.pair)) {
      const setups = groupAlg(alg, pair)!.filter((g) => g.kind === 'setup').flatMap((g) => g.moves);
      expect(setups.length % 2, alg).toBe(0);
      for (const m of new Set(setups.map((s) => s[0]))) expect(apply(SOLVED, setups.filter((s) => s[0] === m).join(' ')), alg).toEqual(SOLVED);
    }
  });
  it('are nothing for a text that is not an algorithm', () => {
    expect(groupAlg('hello')).toBeNull();
    expect(groupAlg('')).toEqual([]);
  });

  it.each([
    ["F R U R' U' F'", "(F) [R U R' U'] (F')"],
    ["R U R' U' R' F R F'", "[R U R' U'] [R' F R F']"],
    ["R U R' U R U2 R'", "[R U R' U R U2 R']"],
    ["r U R' U R U2 r'", "[r U R' U R U2 r']"],
    ["F R U R' U' F' f R U R' U' f'", "(F) [R U R' U'] (F') (f) [R U R' U'] (f')"],
    ["R U R' U' M' U R U' r'", "[R U R' U'] *M' U R U' r'*"],
    ["R U R' U' R' F R2 U' R' U' R U R' F'", "[R U R' U'] *R' F R2 U' R'* [U' R U R'] *F'*"],
    ["U M2 U M2 y", "U *M2 U M2* y"],
    ["U R U' R' U' F' U F", "[U R U' R'] [U' F' U F]"],
  ])('%s', (alg, shown) => expect(read(alg)).toBe(shown));
  it.each([
    ["U' R U R' U2 R U' R'", "U' (R U R') [U2 R U' R']"],
    ["y' U R' U R U' R' U' R", "y' U (R' U R) [U' R' U' R]"],
    ["R U R' U' F R' F' R", "(R U R') [U' F R' F' R]"],
    ["F U R U' R' F' R U' R'", "(F U R U' R' F') [R U' R']"],
    ["r' U2 R2 U R2 U r", "*r' U2 R2 U R2 U r*"],
  ])('for a pair: %s', (alg, shown) => expect(read(alg, true)).toBe(shown));

  it('call a mirrored move by the same name', () => {
    expect(groupAlg("L' U' L U")).toEqual([{ kind: 'basic', name: 'sexy', left: true, moves: ["L'", "U'", 'L', 'U'] }]);
    expect(groupAlg("R' U' R U")).toMatchObject([{ name: 'sexy', back: true }]);
    expect(groupAlg("L F' L' F")).toMatchObject([{ name: 'sledgehammer', left: true }]);
  });
  it('call a move and its reverse by opposite names', () => {
    const name = (alg: string) => (groupAlg(alg)![0] as { name: string }).name;
    const back = (alg: string) => invert(alg).map((m) => m.family + ['', '', '2', "'"][m.amount]).join(' ');
    expect(name(back("R U R' U'"))).toBe('sexyInverse');
    expect(name(back("R' F R F'"))).toBe('hedgeslammer');
    expect(name(back("R U R' U R U2 R'"))).toBe('antisune');
  });
});
