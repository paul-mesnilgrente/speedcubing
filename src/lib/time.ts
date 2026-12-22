export type Penalty = 'ok' | '+2' | 'dnf';
export interface Result {
  ms: number;
  penalty: Penalty;
}

/** Final time in ms, cut to the hundredth as in competition. Infinity is a DNF. */
export function finalTime({ ms, penalty }: Result): number {
  if (penalty === 'dnf') return Infinity;
  return Math.floor((ms + (penalty === '+2' ? 2000 : 0)) / 10) * 10;
}

export function formatTime(ms: number | null | undefined, decimals = 2): string {
  if (ms == null) return '–';
  if (ms === Infinity) return 'DNF';
  // Averages are already rounded to the hundredth, times are already cut.
  const unit = 10 ** (3 - decimals);
  const total = Math.floor(ms / unit + 1e-6);
  const perSecond = 10 ** decimals;
  const seconds = Math.floor(total / perSecond);
  const fraction = decimals ? `.${String(total % perSecond).padStart(decimals, '0')}` : '';
  const h = Math.floor(seconds / 3600);
  const m = Math.floor(seconds / 60) % 60;
  const s = seconds % 60;
  if (h) return `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}${fraction}`;
  return m ? `${m}:${String(s).padStart(2, '0')}${fraction}` : `${s}${fraction}`;
}

/** Inspection rules of the World Cube Association: over 15 s is +2, over 17 s is a DNF. */
export function inspectionPenalty(ms: number): Penalty {
  if (ms <= 15_000) return 'ok';
  return ms <= 17_000 ? '+2' : 'dnf';
}

const DAY = 86_400_000;
export function startOfDay(at: number): number {
  const d = new Date(at);
  d.setHours(0, 0, 0, 0);
  return d.getTime();
}
/** Whole calendar days, whatever the changes to and from summer time. */
export const daysBetween = (from: number, to: number) =>
  Math.round((startOfDay(to) - startOfDay(from)) / DAY);
export function addDays(at: number, days: number): number {
  const d = new Date(startOfDay(at));
  d.setDate(d.getDate() + days);
  return d.getTime();
}
