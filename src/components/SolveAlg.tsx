import { Fragment, useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import type { AlgCase, Puzzle } from '../algs/catalog.ts';
import { groupAlg, type Group } from '../cube/groups.ts';
import { useSettings } from '../lib/settings.ts';
import { Alg } from './ui.tsx';

const SIGNS: Partial<Record<Group['kind'], [string, string]>> = { setup: ['(', ')'], basic: ['[', ']'] };
export const isPair = (c: AlgCase) => c.goal === 'f2l';

/** Long runs to memorise are spaced out by three to five, like a phone number. The other groups stay whole: a Sune is one move. */
function split({ kind, moves }: Group): string[][] {
  if (kind !== 'custom' || moves.length < 6) return [moves];
  const parts = Math.round(moves.length / 4);
  return Array.from({ length: parts }, (_, i) =>
    moves.slice(Math.round((i * moves.length) / parts), Math.round(((i + 1) * moves.length) / parts)));
}

function GroupView({ group }: { group: Group }) {
  const [open, close] = SIGNS[group.kind] ?? ['', ''];
  return split(group).map((moves, k) => (
    <Fragment key={k}>
      <span className={`group group-${group.kind}`}>
        {moves.map((m, i) => (
          <Fragment key={i}>
            {i > 0 && ' '}
            <span className="move">
              {i === 0 && open && <span className="sign">{open}</span>}{m}{i === moves.length - 1 && close && <span className="sign">{close}</span>}
            </span>
          </Fragment>
        ))}
      </span>{' '}
    </Fragment>
  ));
}

/**
 * An algorithm that solves something, cut into groups: (set-up), [basic move], bold for the rest.
 * Scrambles have no groups and use `Alg`. With `pair`, it inserts an F2L pair.
 */
export function SolveAlg({ text, pair = false, big }: { text: string; pair?: boolean; big?: boolean }) {
  const groups = useMemo(() => groupAlg(text, pair), [text, pair]);
  if (!groups) return <Alg text={text} big={big} />;
  return (
    <span className={big ? 'alg alg-groups alg-big' : 'alg alg-groups'} translate="no">
      {groups.map((g, i) => <GroupView key={i} group={g} />)}
    </span>
  );
}

/** An algorithm of a lesson. Groups are only shown when it has a basic move, so that `F2` stays `F2`. */
export function LessonAlg({ text, pair, big }: { text: string; pair?: boolean; big?: boolean }) {
  const known = useMemo(() => groupAlg(text, pair)?.some((g) => g.kind === 'basic'), [text, pair]);
  return known ? <SolveAlg text={text} pair={pair} big={big} /> : <Alg text={text} big={big} />;
}

export const readingLesson = (puzzle: Puzzle) => (puzzle === '222' ? '/learn/reading-2x2' : '/learn/reading');

/** Says what each group of this algorithm is. Once folded, it stays folded on every page. */
export function AlgKey({ text, pair = false, puzzle }: { text: string; pair?: boolean; puzzle: Puzzle }) {
  const { t } = useTranslation();
  const { algKey, set } = useSettings();
  const groups = useMemo(() => groupAlg(text, pair) ?? [], [text, pair]);
  const rows = new Map<string, { group: Group; label: string }>();
  for (const group of groups) {
    const id = group.kind === 'basic' ? `${group.name}${group.left ?? ''}-${group.back ?? ''}` : group.kind;
    if (rows.has(id)) continue;
    if (group.kind !== 'basic') {
      rows.set(id, { group, label: t(`read.${group.kind === 'setup' && pair ? 'setupPair' : group.kind}`) });
      continue;
    }
    const name = t(`read.basics.${pair && group.name === 'insert' ? 'insertPair' : group.name}`);
    const side = [group.left && t('read.left'), group.back && t('read.back')].filter(Boolean).join(', ');
    rows.set(id, { group, label: side ? `${name} (${side})` : name });
  }
  if (!rows.size) return null;
  return (
    <details className="alg-key" open={algKey} onToggle={(e) => e.currentTarget.open !== algKey && set({ algKey: e.currentTarget.open })}>
      <summary>{t('read.title')}</summary>
      <dl>
        {[...rows].map(([id, { group, label }]) => (
          <div key={id}>
            <dt className="alg alg-groups" translate="no"><GroupView group={group} /></dt>
            <dd>{label}</dd>
          </div>
        ))}
      </dl>
      <Link to={readingLesson(puzzle)}>{t('read.more')}</Link>
    </details>
  );
}
