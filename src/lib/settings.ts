import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import type { Puzzle } from '../algs/catalog.ts';
import type { Colour } from '../cube/hold.ts';
import { defaultSessionId } from './db.ts';
import { storageName } from './preview.ts';
import type { CrossLevel, F2lLevel } from './steps.ts';

export type Theme = 'system' | 'light' | 'dark';
interface Values {
  /** null follows the browser. */
  language: string | null;
  theme: Theme;
  puzzle: Puzzle;
  /** First stage of the roadmap to work on, or null until the user has told us their level. */
  startStage: Record<Puzzle, string | null>;
  newPerDay: number;
  solvesPerDay: number;
  /** Ids of the lessons the user has finished. */
  lessonsDone: string[];
  goal: Record<Puzzle, number | null>;
  session: Record<Puzzle, string>;
  inspection: boolean;
  inspectionSound: boolean;
  holdMs: number;
  hideTime: boolean;
  crossColour: Colour;
  crossLevel: CrossLevel;
  f2lLevel: F2lLevel;
  /** Press after each pair, to time them one by one. */
  f2lSplits: boolean;
  tempo: number;
}
/** Settings saved before a puzzle was added have nothing for it yet, so it keeps its starting values. */
export function withNewPuzzles<S extends Values>(saved: unknown, start: S): S {
  const old = (saved ?? {}) as Partial<Values>;
  return {
    ...start, ...old,
    startStage: { ...start.startStage, ...old.startStage },
    goal: { ...start.goal, ...old.goal },
    session: { ...start.session, ...old.session },
  };
}
interface Settings extends Values {
  set: (patch: Partial<Values>) => void;
  setFor: <K extends 'startStage' | 'goal' | 'session'>(key: K, puzzle: Puzzle, value: Values[K][Puzzle]) => void;
}

export const useSettings = create<Settings>()(
  persist(
    (set) => ({
      language: null,
      theme: 'system',
      puzzle: '333',
      startStage: { '333': null, '222': null, skewb: null },
      newPerDay: 2,
      solvesPerDay: 12,
      lessonsDone: [],
      goal: { '333': null, '222': null, skewb: null },
      session: { '333': defaultSessionId('333'), '222': defaultSessionId('222'), skewb: defaultSessionId('skewb') },
      inspection: false,
      inspectionSound: true,
      holdMs: 300,
      hideTime: false,
      crossColour: 'white',
      crossLevel: '3',
      f2lLevel: '4',
      f2lSplits: false,
      tempo: 60,
      set: (patch) => set(patch),
      setFor: (key, puzzle, value) => set((s) => ({ [key]: { ...s[key], [puzzle]: value } }) as Partial<Settings>),
    }),
    { name: storageName('speedcubing-settings'), version: 1, merge: withNewPuzzles },
  ),
);
