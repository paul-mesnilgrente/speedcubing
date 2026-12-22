import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useSearchParams } from 'react-router';
import { getSet, SETS, type AlgCase, type SetId } from '../algs/catalog.ts';
import { ReviewCard } from '../components/ReviewCard.tsx';
import { TrainTabs } from '../components/TrainTabs.tsx';
import { Segmented } from '../components/ui.tsx';
import { weakCases } from '../lib/coach.ts';
import { useSettings } from '../lib/settings.ts';
import { algFor, useCaseTimes, useChoices, useProgress } from '../lib/useData.ts';

const PICKS = ['learned', 'weak', 'all'] as const;
type Pick = (typeof PICKS)[number];

/** A random case, never the same twice in a row. */
function draw(cases: AlgCase[], previous?: AlgCase): AlgCase | undefined {
  const others = cases.length > 1 ? cases.filter((c) => c.id !== previous?.id) : cases;
  return others[Math.floor(Math.random() * others.length)];
}

export function TrainPage() {
  const { puzzle } = useSettings();
  const [params, setParams] = useSearchParams();
  const progress = useProgress();
  const times = useCaseTimes();
  const choices = useChoices();
  const { t } = useTranslation();

  const sets = SETS.filter((s) => s.puzzle === puzzle);
  const wanted = params.get('set');
  const setId = (getSet(wanted ?? '')?.puzzle === puzzle ? wanted : 'any') as SetId | 'any';
  const pick = PICKS.find((p) => p === params.get('pick')) ?? 'learned';
  const update = (patch: Record<string, string>) => setParams({ set: setId, pick, ...patch }, { replace: true });

  // Which cases are weak is decided on arrival, not after each attempt.
  const ready = Boolean(progress && times && choices);
  const pool = useMemo(() => {
    if (!progress || !times) return [];
    const all = setId === 'any' ? [...new Set(sets.flatMap((s) => s.cases))] : getSet(setId)!.cases;
    if (pick === 'all') return all;
    if (pick === 'learned') return all.filter((c) => progress.has(c.id));
    const inPool = new Map([...times].filter(([id]) => all.some((c) => c.id === id)));
    const weak = new Set(weakCases(inPool));
    return all.filter((c) => weak.has(c.id) || (progress.get(c.id)?.lapses ?? 0) >= 2);
  }, [ready, puzzle, setId, pick]);

  if (!ready) return null;
  return (
    <div className="page narrow">
      <TrainTabs />
      <h1>{t('train.title')}</h1>
      <div className="filters">
        <label className="field">
          <span>{t('train.set')}</span>
          <select value={setId} onChange={(e) => update({ set: e.target.value })}>
            <option value="any">{t('train.any')}</option>
            {sets.map((s) => <option key={s.id} value={s.id}>{t(`sets.${s.id}.title`)}</option>)}
          </select>
        </label>
        <Segmented<Pick> label={t('train.pick')} value={pick} onChange={(p) => update({ pick: p })}
          options={PICKS.map((p) => ({ value: p, label: t(`train.picks.${p}`) }))} />
      </div>
      {pool.length ? (
        <Drill key={`${puzzle}-${setId}-${pick}`} pool={pool} choices={choices!} />
      ) : (
        <div className="panel empty">
          <p>{t(`train.empty.${pick === 'weak' ? 'weak' : 'learned'}`)}</p>
          <div className="row">
            <button type="button" className="button primary" onClick={() => update({ pick: 'all' })}>{t('train.tryAll')}</button>
            <Link to="/" className="button">{t('train.toCoach')}</Link>
          </div>
        </div>
      )}
    </div>
  );
}

function Drill({ pool, choices }: { pool: AlgCase[]; choices: ReadonlyMap<string, string> }) {
  const { t } = useTranslation();
  const [round, setRound] = useState(() => ({ n: 0, c: draw(pool)! }));
  return (
    <>
      <p className="muted small">{t('train.count', { count: pool.length })}</p>
      <ReviewCard key={round.n} c={round.c} alg={algFor(round.c, choices)} onNext={() => setRound({ n: round.n + 1, c: draw(pool, round.c)! })} />
    </>
  );
}
