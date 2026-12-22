import { useLiveQuery } from 'dexie-react-hooks';
import { useMemo } from 'react';
import type { AlgCase, Puzzle } from '../algs/catalog.ts';
import { recentTimes, type ProgressMap } from './coach.ts';
import { db, solvesOfPuzzle } from './db.ts';

/** Progress on every case, or undefined while loading. */
export function useProgress(): ProgressMap | undefined {
  const rows = useLiveQuery(() => db.cases.toArray(), []);
  return useMemo(() => rows && new Map(rows.map((r) => [r.caseId, r])), [rows]);
}
export function useChoices(): ReadonlyMap<string, string> | undefined {
  const rows = useLiveQuery(() => db.choices.toArray(), []);
  return useMemo(() => rows && new Map(rows.map((r) => [r.caseId, r.alg])), [rows]);
}
export const algFor = (c: AlgCase, choices: ReadonlyMap<string, string> | undefined) => choices?.get(c.id) ?? c.algs[0]!;

export const usePuzzleSolves = (puzzle: Puzzle) => useLiveQuery(() => solvesOfPuzzle(puzzle), [puzzle]);

/** Usual recent time for each case. */
export function useCaseTimes(): Map<string, number> | undefined {
  const rows = useLiveQuery(() => db.attempts.toArray(), []);
  return useMemo(() => rows && recentTimes(rows), [rows]);
}
