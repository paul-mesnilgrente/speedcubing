import type { KPuzzle } from 'cubing/kpuzzle';
import { puzzles } from 'cubing/puzzles';
import { randomScrambleForEvent } from 'cubing/scramble';
import { beforeAll, describe, expect, it } from 'vitest';
import { formatAlg, invert, ORIENTATIONS, SOLVED } from './engine.ts';
import { applySkewb, firstLayer, heldBy, holdWithHome, isSkewbSolved, LAYERS, parseSkewb, parseWca, shortestSkewb, simplifySkewb, toTwizzle, toWca } from './skewb.ts';

const read = (alg: string) => parseSkewb(alg)!;
const ALL = [...'FRBLfrbl'].flatMap((f) => [f, `${f}'`]);
const random = (n: number, from = ALL) => Array.from({ length: n }, () => from[Math.floor(Math.random() * from.length)]!).join(' ');

let kpuzzle: KPuzzle;
beforeAll(async () => {
  kpuzzle = await puzzles.skewb!.kpuzzle();
});
/** Where cubing.js, which has its own simulation, says the pieces are. The turns of a centre on itself do not show. */
const lookThere = (alg: string) => {
  const { CORNERS, CENTERS } = kpuzzle.defaultPattern().applyAlg(alg).patternData;
  return JSON.stringify([CORNERS!.pieces, CORNERS!.orientation, CENTERS!.pieces]);
};
const solvedThere = (alg: string) => ORIENTATIONS.some((o) => lookThere(o) === lookThere(alg));

describe('the skewb', () => {
  it('turns around each corner in three', () => {
    for (const m of ALL) {
      expect(applySkewb(SOLVED, read(`${m} ${m}`))).not.toEqual(SOLVED);
      expect(applySkewb(SOLVED, read(`${m} ${m} ${m}`))).toEqual(SOLVED);
    }
    expect(formatAlg(simplifySkewb(read("R R F F' F F F x x")))).toBe("R' x2");
  });
  it('moves the other half when the whole puzzle turns the other way', () => {
    expect(isSkewbSolved(applySkewb(SOLVED, read("F b'")))).toBe(true);
    expect(isSkewbSolved(applySkewb(SOLVED, read('F b')))).toBe(false);
  });
  it('reads both notations', () => {
    expect(formatAlg(parseWca("R U' L B2")!)).toBe("r B' l b'");
    expect(formatAlg(toWca(read("r B' l b")))).toBe("R U' L B");
    expect(parseWca('F')).toBeNull();
    expect(parseSkewb('U')).toBeNull();
    expect(parseSkewb('R3')).toBeNull();
  });
  it('agrees with cubing.js, turn for turn', () => {
    for (let i = 0; i < 40; i++) {
      const alg = read(`${random(6)} x ${random(4)} y' ${random(3)}`);
      const back = shortestSkewb(applySkewb(SOLVED, alg));
      expect(back.length).toBeLessThanOrEqual(11);
      expect(solvedThere(formatAlg(toTwizzle(alg)))).toBe(back.length === 0);
      // The solution is for the way the puzzle ends up being held.
      expect(solvedThere(formatAlg(toTwizzle([...alg, ...back]))), formatAlg(alg)).toBe(true);
    }
  });
  it('solves competition scrambles as cubing.js does', async () => {
    for (let i = 0; i < 10; i++) {
      const scramble = (await randomScrambleForEvent('skewb')).toString();
      const state = applySkewb(SOLVED, parseWca(scramble)!);
      const moves = shortestSkewb(state);
      expect(isSkewbSolved(applySkewb(state, moves))).toBe(true);
      expect(solvedThere(`${scramble} ${formatAlg(toWca(moves))}`)).toBe(true);
    }
  });
  it('finds shortest solutions', () => {
    expect(shortestSkewb(applySkewb(SOLVED, read('x y')))).toEqual([]);
    for (const alg of ['R', "R F'", "R' F R F'"]) expect(shortestSkewb(applySkewb(SOLVED, read(alg)))).toHaveLength(read(alg).length);
  });
  it('builds a first layer of any colour, at the bottom', () => {
    for (let i = 0; i < 12; i++) {
      const colour = (['U', 'R', 'F', 'D', 'L', 'B'] as const)[i % 6]!;
      const state = applySkewb(SOLVED, read(`${random(9)} z`));
      const { moves, hold } = firstLayer(state, colour);
      expect(moves.length).toBeLessThanOrEqual(7);
      const end = applySkewb(applySkewb(state, hold), heldBy(moves, hold));
      expect(end).toEqual(applySkewb(applySkewb(state, moves), hold));
      const layer = LAYERS[colour];
      expect(holdWithHome(end, layer)).toBeDefined();
      expect(LAYERS.D.filter((s) => layer.includes(end[s]!)).length).toBe(LAYERS.D.length);
    }
  });
  it('undoes algorithms', () => {
    const alg = read(random(12));
    expect(applySkewb(applySkewb(SOLVED, alg), invert(alg))).toEqual(SOLVED);
  });
});
