import { describe, expect, it } from 'vitest';
import { getSet } from '../algs/catalog.ts';
import { crossCounts, crossLength, solveCross } from '../cube/cross.ts';
import { apply, faceOf, SOLVED } from '../cube/engine.ts';
import { crossDone, pairsDone, solvePairs } from '../cube/f2l.ts';
import { asHeld, COLOUR_NAMES, COLOURS, colourOf, frontColour, heldAfter } from '../cube/hold.ts';
import { bestTempo, CROSS_LEVELS, F2L_LEVELS, levelUp, nextStepScramble, nextTempo } from './steps.ts';

describe('holding the cube', () => {
  it('puts the cross colour at the bottom', () => {
    for (const c of COLOUR_NAMES) expect(colourOf(faceOf(apply(SOLVED, COLOURS[c]!.rotation)[31]!))).toBe(c);
    expect(COLOUR_NAMES.map(frontColour)).toEqual(['green', 'green', 'white', 'yellow', 'green', 'green']);
  });
});

describe('cross', () => {
  it('has the known number of positions for each length', () => {
    expect(crossCounts()).toEqual([1, 15, 158, 1394, 9809, 46381, 97254, 34966, 102]);
  });
  it('finds solutions that work and have the shortest length', () => {
    const held = heldAfter("R2 D' F2 U L2 B2 U' R' F D2 L B' U2 R F'", 'white');
    const solutions = solveCross(held);
    expect(solutions.length).toBeGreaterThan(0);
    for (const s of solutions) {
      expect(s.split(' ')).toHaveLength(crossLength(held));
      expect(crossDone(apply(held, s))).toBe(true);
    }
    expect(solveCross(apply(SOLVED, "R'"))).toEqual(['R']);
  });
});

describe('step scrambles', () => {
  it('make a cross of the length asked, for every colour', async () => {
    for (const colour of COLOUR_NAMES)
      for (const level of CROSS_LEVELS.filter((l) => l !== 'any'))
        expect(crossLength(heldAfter(await nextStepScramble({ step: 'cross', colour, level }), colour))).toBe(Number(level));
  }, 60_000);
  it('leave the number of pairs asked, which the example solves', async () => {
    const algs = getSet('f2l')!.cases.map((c) => c.algs[0]!);
    for (const colour of COLOUR_NAMES)
      for (const level of F2L_LEVELS) {
        const held = heldAfter(await nextStepScramble({ step: 'f2l', colour, level }), colour);
        expect([crossDone(held), pairsDone(held)]).toEqual([true, 4 - Number(level)]);
        const steps = solvePairs(held, algs)!;
        const end = asHeld(apply(held, steps.map((s) => s.alg).join(' ')));
        expect([crossDone(end), pairsDone(end)]).toEqual([true, 4]);
      }
  }, 60_000);
});

describe('guidance', () => {
  it('moves up a level after five comfortable times', () => {
    expect(levelUp('cross', '3', [9000, 2000, 2000, 2500, 2000, 9000])).toBe('4');
    expect(levelUp('cross', '3', [2000, 2000])).toBeNull();
    expect(levelUp('cross', '3', [4000, 4000, 4000, 2000, 2000])).toBeNull();
    expect(levelUp('cross', '6', Array(5).fill(3000))).toBe('any');
    expect(levelUp('cross', 'any', Array(5).fill(1000))).toBeNull();
    expect(levelUp('f2l', '4', Array(5).fill(1000))).toBeNull();
  });
  it('adapts the tempo', () => {
    expect([nextTempo(60, 'none'), nextTempo(60, 'some'), nextTempo(60, 'many'), nextTempo(30, 'many')]).toEqual([65, 60, 55, 30]);
    expect(bestTempo([{ bpm: 60, pauses: 'none' }, { bpm: 90, pauses: 'some' }])).toBe(60);
    expect(bestTempo([])).toBeNull();
  });
});
