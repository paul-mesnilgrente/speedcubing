import { getSet, type AlgCase, type Puzzle, type SetId } from '../algs/catalog.ts';
import { getLesson, type Level } from '../courses/courses.ts';
import type { Attempt, CaseProgress, Solve } from './db.ts';
import { isDue, masteryOf } from './review.ts';
import { averageOf } from './stats.ts';
import { finalTime, startOfDay } from './time.ts';

export interface Stage {
  id: string;
  /** Set to learn from. A stage without one is the beginner course. */
  set?: SetId;
  /** Only these groups of the set. */
  groups?: string[];
  /** Lesson that explains this stage. */
  lesson?: string;
}

/** What to learn, in order. Titles and descriptions are in the translations under "stages". */
export const ROADMAP: Record<Puzzle, Stage[]> = {
  '333': [
    { id: 'first-solve', lesson: 'the-cube' },
    { id: 'f2l-basics', set: 'f2l', groups: ['free-pairs'], lesson: 'first-pairs' },
    { id: 'oll2', set: 'oll2', lesson: 'two-look-oll' },
    { id: 'pll2', set: 'pll2', lesson: 'two-look-pll' },
    { id: 'f2l', set: 'f2l', lesson: 'any-pair' },
    { id: 'pll', set: 'pll', lesson: 'full-pll' },
    { id: 'oll', set: 'oll', lesson: 'full-oll' },
  ],
  '222': [
    { id: 'first-solve-2x2', lesson: 'the-2x2' },
    { id: 'ortega-oll', set: 'ortega-oll', lesson: 'ortega-oll' },
    { id: 'ortega-pbl', set: 'ortega-pbl', lesson: 'ortega-pbl' },
    { id: 'cll', set: 'cll', lesson: 'cll' },
    { id: 'eg1', set: 'eg1', lesson: 'eg' },
    { id: 'eg2', set: 'eg2', lesson: 'eg' },
  ],
  skewb: [
    { id: 'skewb-first', lesson: 'the-skewb' },
    { id: 'skewb-top', set: 'skewb-top', lesson: 'skewb-corners' },
    { id: 'skewb-sides', set: 'skewb-sides', lesson: 'skewb-centres' },
    { id: 'skewb-face', set: 'skewb-face', lesson: 'skewb-face' },
    { id: 'skewb-centres', set: 'skewb-centres', lesson: 'skewb-all-centres' },
    { id: 'skewb-advanced', set: 'skewb-advanced', lesson: 'skewb-beyond' },
  ],
};

/** Answers to "Where are you today?", with the stage each one starts from. */
export const LEVELS: Record<Puzzle, { id: string; stage: string }[]> = {
  '333': [
    { id: 'new', stage: 'first-solve' },
    { id: 'beginner', stage: 'f2l-basics' },
    { id: 'twolook', stage: 'f2l' },
    { id: 'pll', stage: 'oll' },
  ],
  '222': [
    { id: 'new', stage: 'first-solve-2x2' },
    { id: 'layers', stage: 'ortega-oll' },
    { id: 'ortega', stage: 'cll' },
    { id: 'cll', stage: 'eg1' },
  ],
  skewb: [
    { id: 'new', stage: 'skewb-first' },
    { id: 'layer', stage: 'skewb-top' },
    { id: 'gesture', stage: 'skewb-face' },
  ],
};

/** Level of the course to suggest to someone who starts from this stage. */
export function startLevel(puzzle: Puzzle, startStage: string | null): Level {
  const first = getLesson(ROADMAP[puzzle].find((s) => s.id === startStage)?.lesson);
  return first?.level ?? 'beginner';
}

export function casesOfStage(stage: Stage): AlgCase[] {
  const cases = getSet(stage.set)?.cases ?? [];
  return stage.groups ? cases.filter((c) => stage.groups!.includes(c.group)) : cases;
}

export type ProgressMap = ReadonlyMap<string, CaseProgress>;

export interface StageStatus {
  stage: Stage;
  total: number;
  learned: number;
  mastered: number;
  state: 'done' | 'current' | 'next';
}

export function roadmapStatus(puzzle: Puzzle, startStage: string, progress: ProgressMap): StageStatus[] {
  const stages = ROADMAP[puzzle];
  const start = Math.max(0, stages.findIndex((s) => s.id === startStage));
  let found = false;
  return stages.map((stage, i) => {
    const cases = casesOfStage(stage);
    const learned = cases.filter((c) => progress.has(c.id)).length;
    const mastered = cases.filter((c) => masteryOf(progress.get(c.id)) === 'mastered').length;
    const done = i < start || (cases.length > 0 && learned === cases.length);
    const state = done ? 'done' : found ? 'next' : 'current';
    if (state === 'current') found = true;
    return { stage, total: cases.length, learned, mastered, state };
  });
}

export interface Plan {
  stages: StageStatus[];
  current: StageStatus | undefined;
  /** Cases to review today, the longest overdue first. */
  reviews: string[];
  /** Cases to learn today. */
  lessons: string[];
  learnedToday: number;
  solvesToday: number;
}

export function planDay(input: {
  puzzle: Puzzle;
  startStage: string;
  progress: ProgressMap;
  newPerDay: number;
  solves: Pick<Solve, 'at'>[];
  now: number;
}): Plan {
  const { puzzle, startStage, progress, newPerDay, solves, now } = input;
  const stages = roadmapStatus(puzzle, startStage, progress);
  const current = stages.find((s) => s.state === 'current');
  const today = startOfDay(now);
  const mine = [...progress.values()].filter((p) => p.puzzle === puzzle);
  // Cases marked as already known start with a longer wait and are not today's lessons.
  const learnedToday = mine.filter((p) => p.learnedAt >= today && p.interval <= 1).length;
  const reviews = mine
    .filter((p) => isDue(p, now))
    .sort((a, b) => a.due - b.due || a.interval - b.interval)
    .map((p) => p.caseId);
  // Reviews come first: with a big backlog, new cases would only make it grow.
  const room = reviews.length > 20 ? 0 : Math.max(0, newPerDay - learnedToday);
  const lessons = current
    ? casesOfStage(current.stage).filter((c) => !progress.has(c.id)).slice(0, room).map((c) => c.id)
    : [];
  return {
    stages, current, reviews, lessons, learnedToday, solvesToday: solves.filter((s) => s.at >= today).length,
  };
}

export type Advice =
  | { id: 'start' | 'backlog' | 'steady' | 'keepSolving' }
  | { id: 'weakCase'; caseId: string; ms: number }
  | { id: 'faster' | 'slower'; before: number; now: number };

export const medianOf = (values: number[]) => [...values].sort((a, b) => a - b)[Math.floor((values.length - 1) / 2)]!;

/** Typical recent time of each case, from its last five attempts. */
export function recentTimes(attempts: Pick<Attempt, 'caseId' | 'ms' | 'at'>[]): Map<string, number> {
  const byCase = new Map<string, number[]>();
  for (const a of [...attempts].sort((x, y) => x.at - y.at)) {
    const list = byCase.get(a.caseId) ?? [];
    list.push(a.ms);
    byCase.set(a.caseId, list);
  }
  return new Map([...byCase].map(([id, list]) => [id, medianOf(list.slice(-5))]));
}

/** Cases at least 40% slower than the user's usual, slowest first. */
export function weakCases(times: Map<string, number>): string[] {
  if (times.size < 4) return [];
  const usual = medianOf([...times.values()]);
  return [...times].filter(([, ms]) => ms > usual * 1.4).sort((a, b) => b[1] - a[1]).map(([id]) => id);
}

/** The one thing most worth telling the user today. */
export function advise(plan: Plan, solves: Solve[], times: Map<string, number>, progress: ProgressMap): Advice {
  if (!solves.length && !progress.size) return { id: 'start' };
  if (plan.reviews.length > 20) return { id: 'backlog' };
  const weak = weakCases(times).find((id) => masteryOf(progress.get(id)) !== 'new');
  if (weak) return { id: 'weakCase', caseId: weak, ms: times.get(weak)! };
  const results = [...solves].sort((a, b) => a.at - b.at).map(finalTime);
  if (results.length < 24) return { id: 'keepSolving' };
  const now = averageOf(results, 12)!;
  const before = averageOf(results.slice(0, -12).slice(-50), Math.min(50, results.length - 12))!;
  if (Number.isFinite(now) && Number.isFinite(before)) {
    if (now < before * 0.97) return { id: 'faster', before, now };
    if (now > before * 1.05) return { id: 'slower', before, now };
  }
  return { id: 'steady' };
}
