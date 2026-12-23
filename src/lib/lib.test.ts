import 'fake-indexeddb/auto';
import { useSettings, withNewPuzzles } from './settings.ts';
import { beforeEach, describe, expect, it } from 'vitest';
import { advise, casesOfStage, planDay, ROADMAP, recentTimes, weakCases } from './coach.ts';
import { parseCsTimer, toCsTimer } from './cstimer.ts';
import { db, deleteSession, ensureSession, type CaseProgress, type Solve } from './db.ts';
import { exportBackup, importBackup } from './backup.ts';
import { alreadyKnown, isDue, review, startReviews, suggestGrade } from './review.ts';
import { averageOf, histogram, rolling, summarise } from './stats.ts';
import { addDays, finalTime, formatTime, inspectionPenalty } from './time.ts';

const NOON = new Date(2026, 11, 22, 12).getTime();

describe('times', () => {
  it('formats', () => {
    expect([12_340, 9_999, 61_005, 3_600_000, 0].map((t) => formatTime(t))).toEqual(['12.34', '9.99', '1:01.00', '1:00:00.00', '0.00']);
    expect(formatTime(Infinity)).toBe('DNF');
    expect(formatTime(null)).toBe('–');
    expect(formatTime(8_970, 1)).toBe('8.9');
    expect(formatTime(8_970, 0)).toBe('8');
  });
  it('applies penalties and cuts to the hundredth', () => {
    expect(finalTime({ ms: 10_019, penalty: 'ok' })).toBe(10_010);
    expect(finalTime({ ms: 10_019, penalty: '+2' })).toBe(12_010);
    expect(finalTime({ ms: 10_019, penalty: 'dnf' })).toBe(Infinity);
  });
  it('gives inspection penalties', () => {
    expect([14_999, 15_000, 15_001, 17_000, 17_001].map(inspectionPenalty)).toEqual(['ok', 'ok', '+2', '+2', 'dnf']);
  });
});

describe('averages', () => {
  const s = (...t: number[]) => t.map((x) => x * 1000);
  it('drops the best and the worst', () => {
    expect(averageOf(s(10, 11, 12, 13, 50), 5)).toBe(12_000);
    expect(averageOf(s(1, 2, 3, 4), 5)).toBeNull();
  });
  it('accepts one DNF in five, not two', () => {
    expect(averageOf([...s(10, 11, 12, 13), Infinity], 5)).toBe(12_000);
    expect(averageOf([...s(10, 11, 12), Infinity, Infinity], 5)).toBe(Infinity);
  });
  it('rounds and rolls', () => {
    expect(averageOf([10_000, 10_010, 10_010, 10_030, 99_000], 5)).toBe(10_020);
    expect(rolling(s(5, 5, 5, 5, 5, 5), 5)).toEqual([null, null, null, null, 5000, 5000]);
  });
  it('summarises with DNFs and with nothing', () => {
    const r = summarise([{ ms: 10_000, penalty: 'ok' }, { ms: 9_000, penalty: 'dnf' }, { ms: 12_000, penalty: 'ok' }]);
    expect(r).toMatchObject({ count: 3, solved: 2, best: 10_000, mean: 11_000, worst: 12_000 });
    expect(summarise([])).toMatchObject({ count: 0, best: null, mean: null });
  });
  it('bins', () => {
    const bins = histogram(s(9.9, 10, 10.4, 15, Infinity));
    expect(bins.reduce((n, b) => n + b.count, 0)).toBe(4);
    expect(bins.length).toBeLessThanOrEqual(12);
    expect(histogram([])).toEqual([]);
  });
});

describe('reviews', () => {
  const p = startReviews('a', '333', NOON);
  it('come back the next day, then less and less often', () => {
    expect(isDue(p, NOON)).toBe(false);
    let x: CaseProgress = p;
    const waits: number[] = [];
    for (let i = 0; i < 7; i++) {
      expect(isDue(x, x.due)).toBe(true);
      x = review(x, 'good', x.due);
      waits.push(x.interval);
    }
    expect(waits).toEqual([3, 7, 16, 35, 70, 140, 180]);
  });
  it('start again after a failure and do not grow when done early', () => {
    const later = { ...p, interval: 35, due: addDays(NOON, 0) };
    expect(review(later, 'again', NOON)).toMatchObject({ interval: 1, lapses: 1 });
    const once = review(later, 'good', NOON);
    expect(review(once, 'good', NOON).interval).toBe(once.interval);
  });
  it('spread the cases already known over a week', () => {
    const dues = Array.from({ length: 14 }, (_, i) => alreadyKnown(String(i), '333', NOON, i).due);
    expect(new Set(dues).size).toBe(7);
  });
  it('suggest a grade', () => {
    expect([suggestGrade(3000, 8), suggestGrade(6000, 8), suggestGrade(12_000, 8)]).toEqual(['good', 'hard', 'again']);
  });
});

describe('coach', () => {
  const plan = (startStage: string, progress = new Map<string, CaseProgress>(), now = NOON) =>
    planDay({ puzzle: '333', startStage, progress, newPerDay: 2, solves: [], now });
  it('starts at the chosen level', () => {
    expect(plan('first-solve').lessons).toEqual([]);
    expect(plan('oll2').lessons).toEqual(['3x3-eoll-line', '3x3-eoll-l-shape']);
    expect(plan('oll2').stages.map((s) => s.state)).toEqual(['done', 'done', 'current', 'next', 'next', 'next', 'next']);
  });
  it('stops new cases once the day is done, and brings them back as reviews tomorrow', () => {
    const progress = new Map(plan('oll2').lessons.map((id) => [id, startReviews(id, '333', NOON)]));
    expect(plan('oll2', progress)).toMatchObject({ lessons: [], reviews: [], learnedToday: 2 });
    const tomorrow = plan('oll2', progress, addDays(NOON, 1));
    expect(tomorrow.reviews).toHaveLength(2);
    expect(tomorrow.lessons).toHaveLength(2);
  });
  it('moves to the next stage, sharing cases between sets', () => {
    const stage = ROADMAP['333'].find((s) => s.id === 'pll2')!;
    const progress = new Map(casesOfStage(stage).map((c) => [c.id, alreadyKnown(c.id, '333', NOON, 0)]));
    const after = plan('pll2', progress);
    expect(after.current?.stage.id).toBe('f2l');
    expect(after.stages.find((s) => s.stage.id === 'pll')!.learned).toBe(4);
  });
  it('points at the slow case', () => {
    const attempts = ['a', 'b', 'c', 'd'].flatMap((caseId, i) => [{ caseId, at: 1, ms: i === 3 ? 6000 : 2000 }]);
    expect(weakCases(recentTimes(attempts))).toEqual(['d']);
    const progress = new Map([['d', startReviews('d', '333', NOON)]]);
    expect(advise(plan('oll2', progress), [], recentTimes(attempts), progress)).toMatchObject({ id: 'weakCase', caseId: 'd' });
  });
});

describe('storage', () => {
  const solve = (id: string, over: Partial<Solve> = {}): Solve => ({
    id, sessionId: 'main-333', puzzle: '333', at: NOON, ms: 12_345, penalty: 'ok', scramble: 'R U', ...over,
  });
  beforeEach(() => Promise.all(db.tables.map((t) => t.clear())));

  it('creates the first session once', async () => {
    await Promise.all([ensureSession('333'), ensureSession('333')]);
    expect(await db.sessions.count()).toBe(1);
  });
  it('deletes only the solves of the session', async () => {
    await db.solves.bulkPut([solve('a'), solve('b', { sessionId: 'other' })]);
    await deleteSession('main-333');
    expect((await db.solves.toArray()).map((s) => s.id)).toEqual(['b']);
  });
  it('restores a backup without doubling anything', async () => {
    await db.solves.bulkPut([solve('a'), solve('b')]);
    const text = await exportBackup();
    await db.solves.clear();
    await importBackup(text);
    await importBackup(text);
    expect(await db.solves.toArray()).toEqual([solve('a'), solve('b')]);
    await expect(importBackup('{}')).rejects.toThrow();
  });

  const file = JSON.stringify({
    session1: [[[0, 12_345], "R U R'", '', 1_700_000_000], [[2000, 9000], 'F', 'oops', 1_700_000_100], [[-1, 8000], 'B', '', 1_700_000_200]],
    session2: [[[0, 3000], 'R U', '', 1_700_000_300]],
    session3: [[[0, 60_000], 'Rw', '', 1_700_000_400]],
    session4: [[[0, 7000], "R U' L B", '', 1_700_000_500]],
    session5: [],
    properties: { sessionData: JSON.stringify({ 1: { name: 'Main', opt: {} }, 2: { name: 2, opt: { scrType: '222so' } }, 4: { name: 'Skewb', opt: { scrType: 'skbso' } }, 3: { name: 'Big', opt: { scrType: '555wca' } } }) },
  });
  it('imports csTimer', async () => {
    const { sessions, solves, skipped } = parseCsTimer(file);
    expect(sessions.map((s) => [s.name, s.puzzle])).toEqual([['csTimer Main', '333'], ['csTimer 2', '222'], ['csTimer Skewb', 'skewb']]);
    expect(solves.map(finalTime)).toEqual([12_340, 11_000, Infinity, 3000, 7000]);
    expect(solves[1]).toMatchObject({ comment: 'oops', at: 1_700_000_100_000 });
    expect(skipped).toEqual(['Big']);
    expect(parseCsTimer(file).solves.map((s) => s.id)).toEqual(solves.map((s) => s.id));
    expect(() => parseCsTimer('{"a":1}')).toThrow();
  });
  it('exports to csTimer and back', () => {
    const first = parseCsTimer(file);
    const back = parseCsTimer(toCsTimer(first.sessions, first.solves));
    expect(back.solves.map(({ ms, penalty, puzzle, scramble, at }) => ({ ms, penalty, puzzle, scramble, at }))).toEqual(
      first.solves.map(({ ms, penalty, puzzle, scramble, at }) => ({ ms, penalty, puzzle, scramble, at })),
    );
  });
});

it('gives a puzzle added since the last visit its starting settings', () => {
  const start = useSettings.getInitialState();
  const saved = { puzzle: '222', startStage: { '333': 'oll', '222': null }, goal: { '333': 15, '222': null }, session: { '333': 'mine', '222': 'main-222' } };
  const now = withNewPuzzles(JSON.parse(JSON.stringify(saved)), start);
  expect(now.session).toEqual({ '333': 'mine', '222': 'main-222', skewb: 'main-skewb' });
  expect(now.startStage).toEqual({ '333': 'oll', '222': null, skewb: null });
  expect(now.goal.skewb).toBeNull();
  expect(now.puzzle).toBe('222');
  expect(withNewPuzzles(undefined, start)).toEqual(start);
});
