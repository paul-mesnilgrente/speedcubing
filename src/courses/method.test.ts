import { describe, expect, it } from 'vitest';
import { apply, normalise, SOLVED } from '../cube/engine.ts';
import { actionsToAlg, drillSetup, solveStep, STEPS, type StepId } from './method.ts';

/** Most uses of the moves a lesson says are needed. */
const LIMITS: Partial<Record<StepId, number>> = {
  'yellow-cross': 3, 'yellow-edges': 2, 'corner-place': 2, '2x2-orient': 3, '2x2-permute': 2,
};

describe.each(Object.keys(STEPS) as StepId[])('%s', (id) => {
  it('can always be finished with what its lesson teaches', () => {
    for (let i = 0; i < 60; i++) {
      const setup = drillSetup(id);
      const start = apply(SOLVED, setup);
      const actions = solveStep(id, start);
      const end = normalise(apply(start, actionsToAlg(actions)));
      expect(STEPS[id].done(end), setup).toBe(true);
      const uses = actions.filter((a) => a.times).length;
      if (LIMITS[id]) expect(uses, setup).toBeLessThanOrEqual(LIMITS[id]);
    }
  });
});
