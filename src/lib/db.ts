import Dexie, { type Table } from 'dexie';
import type { Puzzle } from '../algs/catalog.ts';
import { storageName } from './preview.ts';
import type { Penalty } from './time.ts';

export interface Session {
  id: string;
  puzzle: Puzzle;
  name: string;
  createdAt: number;
}
export interface Solve {
  id: string;
  sessionId: string;
  puzzle: Puzzle;
  at: number;
  ms: number;
  penalty: Penalty;
  scramble: string;
  /** The moves of the solve, when the user has written them down to replay it. */
  solution?: string;
  comment?: string;
}
/** Where the user stands with one case. There is no row for a case never started. */
export interface CaseProgress {
  caseId: string;
  puzzle: Puzzle;
  /** Days between the last review and the next. 0 while still learning. */
  interval: number;
  due: number;
  learnedAt: number;
  reviewedAt: number;
  lapses: number;
}
export interface Attempt {
  id: string;
  caseId: string;
  at: number;
  ms: number;
}
/** The algorithm chosen for a case, from the library or typed by the user. */
export interface Choice {
  caseId: string;
  alg: string;
}
/** One go at a single step of the solve. */
export interface Drill {
  id: string;
  step: 'cross' | 'f2l' | 'lookahead';
  /** Moves of the shortest cross, or number of pairs to solve. */
  level: string;
  at: number;
  ms: number;
  scramble: string;
  /** Time spent on each pair. */
  splits?: number[];
  /** Metronome, and how often the user had to wait. */
  bpm?: number;
  pauses?: 'none' | 'some' | 'many';
}

/** What a quiz answer is given as: the name of the case, or the algorithm that solves it. */
export type AnswerKind = 'name' | 'alg';
/** One answer in the recognition quiz. */
export interface Recognition {
  id: string;
  caseId: string;
  at: number;
  ms: number;
  ok: boolean;
  kind: AnswerKind;
}

export const TABLES = ['sessions', 'solves', 'cases', 'attempts', 'choices', 'drills', 'recognitions'] as const;

class Database extends Dexie {
  sessions!: Table<Session, string>;
  solves!: Table<Solve, string>;
  cases!: Table<CaseProgress, string>;
  attempts!: Table<Attempt, string>;
  choices!: Table<Choice, string>;
  recognitions!: Table<Recognition, string>;
  drills!: Table<Drill, string>;

  constructor() {
    super(storageName('speedcubing'));
    this.version(1).stores({
      sessions: 'id, puzzle, createdAt',
      solves: 'id, [sessionId+at], [puzzle+at], at',
      cases: 'caseId, puzzle, due',
      attempts: 'id, [caseId+at], at',
      choices: 'caseId',
    });
    this.version(2).stores({ drills: 'id, [step+at]' });
    this.version(3).stores({ recognitions: 'id, caseId, at' });
  }
}
export const db = new Database();
export const newId = () => crypto.randomUUID();

/** The first session of each puzzle has a fixed id, so that it can never be created twice. */
export const defaultSessionId = (puzzle: Puzzle) => `main-${puzzle}`;
export async function ensureSession(puzzle: Puzzle): Promise<void> {
  const id = defaultSessionId(puzzle);
  await db.transaction('rw', db.sessions, async () => {
    if (await db.sessions.where({ puzzle }).count()) return;
    await db.sessions.put({ id, puzzle, name: '1', createdAt: Date.now() });
  });
}

export async function deleteSession(id: string): Promise<void> {
  await db.transaction('rw', db.sessions, db.solves, async () => {
    await db.solves.where('[sessionId+at]').between([id, Dexie.minKey], [id, Dexie.maxKey]).delete();
    await db.sessions.delete(id);
  });
}

export const solvesOfSession = (id: string) =>
  db.solves.where('[sessionId+at]').between([id, Dexie.minKey], [id, Dexie.maxKey]).toArray();
export const solvesOfPuzzle = (puzzle: Puzzle) =>
  db.solves.where('[puzzle+at]').between([puzzle, Dexie.minKey], [puzzle, Dexie.maxKey]).toArray();
export const drillsOf = (step: Drill['step']) =>
  db.drills.where('[step+at]').between([step, Dexie.minKey], [step, Dexie.maxKey]).toArray();
