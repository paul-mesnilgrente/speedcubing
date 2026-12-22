import type { Puzzle } from '../algs/catalog.ts';

const ready = new Map<Puzzle, Promise<string>>();

async function generate(puzzle: Puzzle): Promise<string> {
  const { randomScrambleForEvent } = await import('cubing/scramble');
  return (await randomScrambleForEvent(puzzle)).toString();
}

function prepare(puzzle: Puzzle): Promise<string> {
  const next = generate(puzzle);
  ready.set(puzzle, next);
  // Try again next time instead of remembering a failure.
  next.catch(() => ready.get(puzzle) === next && ready.delete(puzzle));
  return next;
}

/** A random-state scramble, as in competition. The following one is prepared in the background. */
export async function nextScramble(puzzle: Puzzle): Promise<string> {
  const current = ready.get(puzzle) ?? prepare(puzzle);
  const scramble = await current;
  if (ready.get(puzzle) === current) prepare(puzzle);
  return scramble;
}
