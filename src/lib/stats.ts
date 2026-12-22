import { finalTime, type Result } from './time.ts';

const roundHundredth = (ms: number) => Math.round(ms / 10) * 10;
const mean = (times: number[]) => times.reduce((a, b) => a + b, 0) / times.length;

/**
 * Average of the last n results, without the best and worst 5% (at least one of each).
 * Returns null when there are fewer than n results, Infinity for a DNF average.
 */
export function averageOf(times: number[], n: number): number | null {
  if (times.length < n) return null;
  const trim = Math.ceil(n * 0.05);
  const kept = times.slice(-n).sort((a, b) => a - b).slice(trim, n - trim);
  const value = mean(kept);
  return Number.isFinite(value) ? roundHundredth(value) : Infinity;
}

/** The average ending at each result. */
export function rolling(times: number[], n: number): (number | null)[] {
  return times.map((_, i) => (i + 1 < n ? null : averageOf(times.slice(i + 1 - n, i + 1), n)));
}

const best = (values: (number | null)[]) =>
  values.reduce<number | null>((min, v) => (v !== null && (min === null || v < min) ? v : min), null);

export interface Summary {
  count: number;
  solved: number;
  best: number | null;
  worst: number | null;
  mean: number | null;
  deviation: number | null;
  averages: { n: number; current: number | null; best: number | null }[];
}

export function summarise(results: Result[]): Summary {
  const times = results.map(finalTime);
  const finite = times.filter(Number.isFinite);
  const average = finite.length ? mean(finite) : null;
  return {
    count: times.length,
    solved: finite.length,
    best: best(times),
    worst: finite.length ? finite.reduce((a, b) => Math.max(a, b)) : null,
    mean: average === null ? null : roundHundredth(average),
    deviation:
      average === null || finite.length < 2
        ? null
        : roundHundredth(Math.sqrt(finite.reduce((a, t) => a + (t - average) ** 2, 0) / (finite.length - 1))),
    averages: [5, 12, 50, 100].map((n) => ({ n, current: averageOf(times, n), best: best(rolling(times, n)) })),
  };
}

export interface Bin {
  from: number;
  to: number;
  count: number;
}
/** Groups finished times in at most `max` ranges of a round number of seconds. */
export function histogram(times: number[], max = 12): Bin[] {
  const finite = times.filter(Number.isFinite);
  if (!finite.length) return [];
  const low = finite.reduce((a, b) => Math.min(a, b));
  const high = finite.reduce((a, b) => Math.max(a, b));
  const width = [500, 1000, 2000, 5000, 10_000, 20_000, 30_000, 60_000, 120_000, 300_000, 600_000, 3_600_000].find(
    (w) => Math.floor(high / w) - Math.floor(low / w) < max,
  ) ?? high - low + 1;
  const first = Math.floor(low / width);
  const bins = Array.from({ length: Math.floor(high / width) - first + 1 }, (_, i) => ({
    from: (first + i) * width,
    to: (first + i + 1) * width,
    count: 0,
  }));
  for (const t of finite) bins[Math.floor(t / width) - first]!.count++;
  return bins;
}
