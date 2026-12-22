import type { Puzzle } from '../algs/catalog.ts';
import type { CaseProgress } from './db.ts';
import { addDays, daysBetween } from './time.ts';

export type Grade = 'again' | 'hard' | 'good';

/** Days before each review when all goes well. After the last one, the wait keeps doubling. */
const STEPS = [1, 3, 7, 16, 35];
/** From this wait on, a case counts as mastered. */
export const MASTERED_DAYS = 16;
const MAX_DAYS = 180;

export const startReviews = (caseId: string, puzzle: Puzzle, now: number): CaseProgress => ({
  caseId, puzzle, interval: STEPS[0]!, due: addDays(now, STEPS[0]!), learnedAt: now, reviewedAt: now, lapses: 0,
});

/** For a case the user already knew: a first check within the week, spread over the days. */
export const alreadyKnown = (caseId: string, puzzle: Puzzle, now: number, index: number): CaseProgress => ({
  ...startReviews(caseId, puzzle, now), interval: 7, due: addDays(now, 1 + (index % 7)),
});

export function review(p: CaseProgress, grade: Grade, now: number): CaseProgress {
  // Reviewing twice in a day must not push the next date further.
  const early = p.interval > 0 && grade === 'good' && !isDue(p, now);
  let interval = p.interval;
  if (grade === 'again') interval = 1;
  else if (grade === 'hard') interval = Math.max(1, Math.round(p.interval * 0.6));
  else if (!early) interval = STEPS.find((d) => d > p.interval) ?? Math.min(MAX_DAYS, p.interval * 2);
  return {
    ...p, interval, reviewedAt: now, due: addDays(now, interval), lapses: p.lapses + (grade === 'again' ? 1 : 0),
  };
}

export const isDue = (p: CaseProgress, now: number) => daysBetween(p.due, now) >= 0;
export type Mastery = 'new' | 'learning' | 'mastered';
export const masteryOf = (p: CaseProgress | undefined): Mastery =>
  !p ? 'new' : p.interval >= MASTERED_DAYS ? 'mastered' : 'learning';

/** Suggests a grade from the time: about a second to recognise, then the speed of the turns. */
export function suggestGrade(ms: number, turns: number): Grade {
  if (ms <= 1500 + turns * 260) return 'good';
  return ms <= 3000 + turns * 550 ? 'hard' : 'again';
}
