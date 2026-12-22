import { cube3x3x3 } from 'cubing/puzzles';
import { expect, it } from 'vitest';
import { apply, formatAlg, parseAlg, simplify, SOLVED } from './engine.ts';

const repeat = (alg: string, n: number) => Array(n).fill(alg).join(' ');

it('turns like a real cube', () => {
  expect(apply(SOLVED, repeat("R U R' U'", 6))).toEqual(SOLVED);
  expect(apply(SOLVED, repeat('R U', 105))).toEqual(SOLVED);
  expect(apply(SOLVED, repeat('R U', 35))).not.toEqual(SOLVED);
  for (const [a, b] of [['r', 'x L'], ['M', "x' R L'"], ['S', "z F' B"], ['E', "y' U D'"], ['b', "z' F"], ['Rw', 'r']])
    expect(apply(SOLVED, a!)).toEqual(apply(SOLVED, b!));
});

it('agrees with cubing.js on which algorithms do nothing', async () => {
  const kpuzzle = await cube3x3x3.kpuzzle();
  const solved = kpuzzle.defaultPattern();
  for (const alg of ["R U R' U' M2 S E'", repeat("R U R' U'", 6), "x y z' y' x", "r U R' U' M U R U' R'", repeat("F B' U", 36)]) {
    expect(solved.applyAlg(alg).isIdentical(solved)).toBe(String(apply(SOLVED, alg)) === String(SOLVED));
  }
});

it('merges turns of the same layer', () => {
  expect(formatAlg(simplify(parseAlg("U U2 R R' U F")!))).toBe('F');
});
