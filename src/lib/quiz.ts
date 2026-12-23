import type { AlgCase, SetId } from '../algs/catalog.ts';
import { apply, SOLVED, type State } from '../cube/engine.ts';
import { kitOf } from '../cube/kit.ts';
import { medianOf } from './coach.ts';
import type { AnswerKind, Recognition } from './db.ts';

/** Sets whose cases have names cubers use. In the others a name is only a number, so only algorithms are asked. */
const NAMED: SetId[] = ['oll2', 'oll', 'pll2', 'pll', 'ortega-oll', 'ortega-pbl', 'skewb-top', 'skewb-sides'];
export const canAskName = (set: SetId) => NAMED.includes(set);
/** Full OLL has names, but most people know its algorithms rather than its numbers. */
export const defaultKind = (set: SetId): AnswerKind => (canAskName(set) && set !== 'oll' ? 'name' : 'alg');

const CHOICES = 4;
const ROUND = 20;
const TURNS = ['', 'U', 'U2', "U'"];
const HOLDS = ['', 'y', 'y2', "y'"];

type Random = () => number;
const pick = <T,>(items: readonly T[], random: Random): T => items[Math.floor(random() * items.length)]!;

function shuffle<T>(items: readonly T[], random: Random): T[] {
  const out = [...items];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [out[i], out[j]] = [out[j]!, out[i]!];
  }
  return out;
}

/** The case as it can turn up in a solve: any turn of the last layer, and any side in front. */
export function seenFromAnywhere(c: AlgCase, random: Random = Math.random): State {
  const hold = pick(HOLDS, random);
  if (c.puzzle === 'skewb') return kitOf(c.puzzle).apply(c.state, hold);
  const turned = apply(c.state, pick(TURNS, random));
  if (c.goal !== 'f2l') return apply(turned, hold);
  // The pair has to stay in front to be seen, so only its colours change.
  const colours = apply(SOLVED, hold);
  return turned.map((sticker) => colours[sticker]!);
}

export interface Question {
  c: AlgCase;
  state: State;
  choices: AlgCase[];
}

/** Wrong answers come from the same step, first from the cases being practised and those that look alike. */
export function makeQuestion(c: AlgCase, pool: AlgCase[], set: AlgCase[], random: Random = Math.random): Question {
  const wrong = set
    // The top of a skewb has too few cases to leave out those of the other step.
    .filter((o) => (o.goal === c.goal || c.puzzle === 'skewb') && o.id !== c.id)
    .map((o) => ({ o, rank: random() + (pool.includes(o) ? 0.6 : 0) + (o.group === c.group ? 0.6 : 0) }))
    .sort((a, b) => b.rank - a.rank)
    .slice(0, CHOICES - 1)
    .map(({ o }) => o);
  return { c, state: seenFromAnywhere(c, random), choices: shuffle([c, ...wrong], random) };
}

/** Typical time of the right answers, or null without any. */
export function usualTime(answers: Pick<Recognition, 'ms' | 'ok'>[]): number | null {
  const right = answers.filter((a) => a.ok).map((a) => a.ms);
  return right.length ? medianOf(right) : null;
}

/** How often each case should be asked, from its last five answers: more when it is new, missed or slow. */
export function weights(cases: AlgCase[], history: Recognition[]): Map<string, number> {
  const recent = new Map(cases.map((c) => [c.id, [] as Recognition[]]));
  for (const r of [...history].sort((a, b) => a.at - b.at)) recent.get(r.caseId)?.push(r);
  for (const [id, list] of recent) recent.set(id, list.slice(-5));
  const usual = usualTime([...recent.values()].flat());
  return new Map([...recent].map(([id, list]) => {
    if (!list.length) return [id, 2];
    const time = usualTime(list);
    const missed = list.filter((r) => !r.ok).length / list.length;
    return [id, 1 + 3 * missed + (usual && time && time > usual * 1.4 ? 1.5 : 0)];
  }));
}

/** The cases of a round. Every case comes once before any comes back, and never twice in a row. */
export function planRound(pool: AlgCase[], history: Recognition[], random: Random = Math.random): AlgCase[] {
  const weight = weights(pool, history);
  const length = Math.min(ROUND, pool.length * 3);
  const out: AlgCase[] = [];
  while (out.length < length) {
    const pass = pool
      .map((c) => ({ c, rank: random() ** (1 / weight.get(c.id)!) }))
      .sort((a, b) => b.rank - a.rank)
      .map(({ c }) => c)
      .slice(0, length - out.length);
    // The heaviest cases get into the round, but must not always open it.
    const mixed = shuffle(pass, random);
    if (mixed.length > 1 && mixed[0] === out.at(-1)) mixed.push(mixed.shift()!);
    out.push(...mixed);
  }
  return out;
}

export interface Answer {
  c: AlgCase;
  ms: number;
  ok: boolean;
}

/** Cases to go over after a round: the missed ones, then those far slower than the rest. */
export function toRevisit(answers: Answer[]): AlgCase[] {
  const usual = usualTime(answers);
  const missed = answers.filter((a) => !a.ok);
  const slow = answers.filter((a) => a.ok && usual !== null && a.ms > usual * 1.6).sort((a, b) => b.ms - a.ms);
  return [...new Set([...missed, ...slow].map((a) => a.c))];
}
