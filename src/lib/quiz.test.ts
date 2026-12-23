import { describe, expect, it } from 'vitest';
import { SETS } from '../algs/catalog.ts';
import { apply, normalise, pieceSize, SOLVED } from '../cube/engine.ts';
import { checkAlg, GOALS } from '../cube/goals.ts';
import type { Recognition } from './db.ts';
import { makeQuestion, planRound, toRevisit, usualTime, weights } from './quiz.ts';

const pll = SETS.find((s) => s.id === 'pll')!.cases;
const row = (caseId: string, ms: number, ok = true, at = 0): Recognition => ({ id: `${caseId}${at}${ms}`, caseId, at, ms, ok, kind: 'name' });

describe('questions', () => {
  it.each(SETS.map((s) => [s.id, s.cases] as const))('%s: exactly one answer solves the picture', (_, cases) => {
    for (const c of cases)
      for (let i = 0; i < 4; i++) {
        const { state, choices } = makeQuestion(c, cases, cases);
        expect(new Set(choices).size).toBe(Math.min(4, cases.filter((o) => (o.goal === c.goal || c.puzzle === 'skewb')).length));
        // F2L questions change the colours, not the pieces' places: undo that before checking.
        const held = c.goal === 'f2l' ? unshift(state) : c.puzzle !== '333' ? state : normalise(state);
        expect(GOALS[c.goal](held)).toBe(false);
        const right = choices.filter((o) => checkAlg(held, o.algs[0]!, c.goal) === 'ok' || (c.goal !== 'f2l' && ['y', 'y2', "y'"].some((y) => checkAlg(held, `${y} ${o.algs[0]}`, c.goal) === 'ok')));
        expect(right.map((o) => o.id), c.id).toEqual([c.id]);
      }
  });
});

/** Puts back the colours of a cube whose centres were renamed along with everything else. */
function unshift(state: readonly number[]): number[] {
  const names: number[] = [];
  const y = [0, 1, 2, 3].map((n) => Array.from({ length: n }, () => 'y').join(' '));
  for (const turns of y) {
    const colours = apply(SOLVED, turns);
    if ([4, 13, 22, 31, 40, 49].every((i) => state[i] === colours[i])) colours.forEach((s, i) => (names[s] = i));
  }
  expect(names.filter((_, i) => pieceSize(i) === 1)).toHaveLength(6);
  return state.map((s) => names[s]!);
}

describe('rounds', () => {
  it('ask everything once before repeating, never twice in a row', () => {
    for (let i = 0; i < 50; i++) {
      const few = planRound(pll.slice(0, 5), []);
      expect(few).toHaveLength(15);
      expect(new Set(few.slice(0, 5)).size).toBe(5);
      expect(few.some((c, k) => k > 0 && c === few[k - 1])).toBe(false);
      expect(new Set(planRound(pll, [])).size).toBe(20);
    }
    expect(planRound(pll.slice(0, 1), [])).toHaveLength(3);
  });
  it('favour new, missed and slow cases', () => {
    const [a, b, c, d] = pll.map((x) => x.id) as [string, string, string, string];
    const w = weights(pll.slice(0, 4), [row(a, 1000), row(a, 1100, true, 1), row(b, 900, false), row(c, 4000)]);
    expect(w.get(a)).toBe(1);
    expect(w.get(b)).toBe(4);
    expect(w.get(c)).toBe(2.5);
    expect(w.get(d)).toBe(2);
  });
  it('list what to go over', () => {
    const [a, b, c, d] = pll as [typeof pll[0], typeof pll[0], typeof pll[0], typeof pll[0]];
    expect(toRevisit([{ c: a, ms: 1000, ok: true }, { c: b, ms: 1100, ok: true }, { c: c, ms: 3000, ok: true }, { c: d, ms: 500, ok: false }])).toEqual([d, c]);
    expect(usualTime([{ ms: 500, ok: false }])).toBeNull();
  });
});
