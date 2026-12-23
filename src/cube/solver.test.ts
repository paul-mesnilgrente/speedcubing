import { cube3x3x3 } from 'cubing/puzzles';
import { describe, expect, it } from 'vitest';
import { getCase } from '../algs/catalog.ts';
import { analyse } from './analyse.ts';
import { apply, FACES, faceOf, formatAlg, parseAlg, SOLVED, type State } from './engine.ts';
import { isSolved, view } from './frame.ts';
import { solves } from './goals.ts';
import { kitOf } from './kit.ts';
import { movesOf, solveCfop, solveOrtega, solveSkewb, turnsIn } from './method.ts';
import { orbitsOf, readPaint } from './pieces.ts';
import { scrambleTo, shortest222 } from './shortest.ts';

/** Always the same scrambles, so that a failure can be repeated. */
let seed = 7;
const random = (n: number) => (seed = (seed * 48271) % 2147483647) % n;
const scramble = (faces = 'URFDLB', length = 25) =>
  Array.from({ length }, () => faces[random(faces.length)] + ['', "'", '2'][random(3)]!).join(' ');
const many = (n: number, faces?: string) => Array.from({ length: n }, () => scramble(faces));
const none = new Map<string, string>();
const paintOf = (state: State) => state.map(faceOf);

// 60 full solves: past the usual 5 s limit on a slow machine.
it('solves any 3x3 step by step, from any colour', { timeout: 60_000 }, () => {
  let turns = 0;
  many(60).forEach((s, i) => {
    const start = apply(SOLVED, s);
    const steps = solveCfop(start, { colour: FACES[i % 6]!, lastLayer: i % 2 ? 'two' : 'four', choices: none });
    expect(isSolved(apply(start, movesOf(steps)), 3), s).toBe(true);
    turns += turnsIn(movesOf(steps));
  });
  expect(turns / 60).toBeLessThan(70);
});

it('solves any 2x2 step by step, from any colour', () => {
  many(120).forEach((s, i) => {
    const start = apply(SOLVED, `${['', 'x', 'y z'][i % 3]} ${s}`);
    const steps = solveOrtega(start, { colour: FACES[i % 6]!, choices: none });
    expect(isSolved(apply(start, movesOf(steps)), 2), s).toBe(true);
  });
});

it('uses the algorithms the user chose', () => {
  const c = getCase('3x3-oll-27')!;
  for (const alg of c.algs.slice(0, 3)) {
    const [step] = solveCfop(c.state, { colour: 'D', lastLayer: 'two', choices: new Map([[c.id, alg]]) });
    expect(step).toMatchObject({ kind: 'oll', caseId: c.id });
    expect(formatAlg(step!.moves)).toContain(formatAlg(parseAlg(alg)!.slice(1)));
  }
});

it('has nothing to do on a solved cube', () => {
  expect(solveCfop(apply(SOLVED, 'x y'), { colour: 'U', lastLayer: 'two', choices: none })).toEqual([]);
  expect(shortest222(apply(SOLVED, 'x y'))).toEqual([]);
});

it('finds the shortest 2x2 solutions', () => {
  for (const s of ['R', "R U'", "R U' F2", "R U R' U'"]) expect(shortest222(apply(SOLVED, s))).toHaveLength(parseAlg(s)!.length);
  for (const s of many(25)) {
    const start = apply(SOLVED, s);
    const moves = shortest222(start);
    expect(moves.length).toBeLessThanOrEqual(11);
    expect(isSolved(apply(start, moves), 2), s).toBe(true);
  }
});

it('describes positions as cubing.js does', async () => {
  const solved = (await cube3x3x3.kpuzzle()).defaultPattern();
  for (const s of many(20)) {
    const { CORNERS, EDGES } = solved.applyAlg(s).patternData;
    const { corners, edges } = orbitsOf(apply(SOLVED, s));
    expect(corners).toEqual({ pieces: [...CORNERS!.pieces], orientation: [...CORNERS!.orientation] });
    expect(edges).toEqual({ pieces: [...EDGES!.pieces], orientation: [...EDGES!.orientation] });
  }
});

describe('a painted cube', () => {
  it('is read back', async () => {
    for (const s of many(20)) {
      const state = apply(SOLVED, s);
      expect(readPaint(paintOf(state), '333')).toEqual({ state });
    }
    for (const s of many(5)) {
      const state = apply(SOLVED, `x y ${s}`);
      const read = readPaint(paintOf(state), '222');
      if ('error' in read) throw new Error(read.error);
      const again = apply(SOLVED, await scrambleTo(read.state, '222'));
      const corners = SOLVED.filter((i) => ![1, 3, 4, 5, 7].includes(i % 9));
      expect(corners.map((i) => faceOf(again[i]!))).toEqual(corners.map((i) => faceOf(state[i]!)));
    }
  });
  it('is refused when it cannot be solved', () => {
    const paint = paintOf(SOLVED);
    const swap = (...pairs: [number, number][]) => {
      const p = [...paint];
      for (const [a, b] of pairs) [p[a], p[b]] = [p[b]!, p[a]!];
      return readPaint(p, '333');
    };
    const flipped = swap([7, 19]);
    expect(flipped).toMatchObject({ error: 'flip' });
    expect(swap([8, 9])).toMatchObject({ error: 'piece' });
    expect(swap([19, 10])).toMatchObject({ error: 'swap' });
    const twisted = [...paint];
    [twisted[8], twisted[9], twisted[20]] = [paint[9]!, paint[20]!, paint[8]!];
    expect(readPaint(twisted, '333')).toMatchObject({ error: 'twist' });
    expect(readPaint(paint.map((c, i) => (i === 7 ? null : c)), '333')).toMatchObject({ error: 'missing', slots: [7] });
  });
});

describe('a replayed solve', () => {
  it('is cut into the steps it was made of', () => {
    for (const s of many(20)) {
      const start = apply(SOLVED, s);
      const steps = solveCfop(start, { colour: 'U', lastLayer: 'two', choices: none });
      const seen = analyse(start, movesOf(steps), '333');
      expect(seen.solved).toBe(true);
      expect(seen.rest).toEqual([]);
      expect(formatAlg(movesOf(seen.steps))).toBe(formatAlg(movesOf(steps)));
      expect(seen.steps.at(0)!.kind).toBe('cross');
    }
  });
  it('keeps the moves of an unfinished solve', () => {
    const seen = analyse(apply(SOLVED, 'R U F'), parseAlg("F' U'")!, '333');
    expect(seen.solved).toBe(false);
    expect([...movesOf(seen.steps), ...seen.rest]).toHaveLength(2);
  });
  it('works on a 2x2', () => {
    for (const s of many(20)) {
      const start = apply(SOLVED, s);
      const steps = solveOrtega(start, { colour: 'U', choices: none });
      const seen = analyse(start, movesOf(steps), '222');
      expect(seen.solved && seen.rest.length === 0, s).toBe(true);
    }
  });
});

describe('the skewb', () => {
  const { apply, readScramble, writeScramble } = kitOf('skewb');
  const scramble = () => Array.from({ length: 11 }, () => 'RULB'[random(4)]! + ['', "'"][random(2)]!).join(' ');
  const starts = Array.from({ length: 24 }, () => apply(SOLVED, readScramble(scramble())!));
  it('is solved step by step, from any colour, and cut back into the same steps', () => {
    starts.forEach((start, i) => {
      const steps = solveSkewb(start, { colour: FACES[i % 6]!, choices: none });
      const seen = analyse(start, movesOf(steps), 'skewb');
      expect(seen.solved && seen.rest.length === 0).toBe(true);
      expect(steps.length).toBeLessThanOrEqual(4);
      expect(formatAlg(movesOf(seen.steps))).toBe(formatAlg(movesOf(steps)));
    });
  });
  it('follows the algorithms chosen by the user, even those that end on another side', () => {
    const choices = new Map([['skewb-corners-pi', "y F' L F L' x"], ['skewb-face-centre', "R' F R F' y2 R' F R F' z'"]]);
    for (const [id, alg] of choices) expect(solves(getCase(id)!.state, alg, getCase(id)!.goal)).toBe(true);
    for (const start of starts) expect(kitOf('skewb').isSolved(apply(start, movesOf(solveSkewb(start, { colour: 'U', choices }))))).toBe(true);
  });
  it('is read from its colours', async () => {
    for (const start of starts.slice(0, 8)) {
      const held = apply(start, 'x y');
      const read = readPaint(held.map(faceOf), 'skewb');
      if ('error' in read) throw new Error(read.error);
      expect(read.state).toEqual(held);
      expect(apply(SOLVED, readScramble(await scrambleTo(held, 'skewb'))!)).toEqual(held);
    }
    expect(writeScramble(readScramble("R U' x")!)).toBe("R U' x");
  });
  it('is refused when it cannot be solved', () => {
    const paint = starts[0]!.map(faceOf);
    const change = (moves: [number, number][]) => paint.map((_, i) => paint[moves.find(([to]) => to === i)?.[1] ?? i]!);
    // Two centres swapped, then a corner twisted on itself (stickers 8, 9 and 20 of the front corner).
    expect(readPaint(change([[4, 13], [13, 4]]), 'skewb')).toMatchObject({ error: 'swap' });
    expect(readPaint(change([[8, 9], [9, 20], [20, 8]]), 'skewb')).toMatchObject({ error: 'twist' });
    expect(readPaint(change([[4, 13]]), 'skewb')).toMatchObject({ error: 'double' });
  });
});

it('renames colours without turning the cube', () => {
  expect(view(apply(SOLVED, 'x y2'))).toEqual(SOLVED);
});
