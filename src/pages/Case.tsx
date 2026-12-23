import { useLiveQuery } from 'dexie-react-hooks';
import { ArrowLeft } from 'lucide-react';
import { lazy, Suspense, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useParams } from 'react-router';
import { getCase, getSet, inSlot, setupFor } from '../algs/catalog.ts';
import { AlgChooser } from '../components/AlgChooser.tsx';
import { CaseView } from '../components/CubeView.tsx';
import { Lesson } from '../components/Lesson.tsx';
import { AlgKey, isPair, SolveAlg } from '../components/SolveAlg.tsx';
import { SlotPicker, slotQuery, useSlot } from '../components/SlotPicker.tsx';
import { Alg, MasteryTag, useCaseName } from '../components/ui.tsx';
import { db } from '../lib/db.ts';
import { alreadyKnown, isDue, masteryOf, startReviews } from '../lib/review.ts';
import { formatTime } from '../lib/time.ts';
import { algFor, useCaseTimes, useChoices } from '../lib/useData.ts';
import { NotFoundPage } from './NotFound.tsx';

const Player = lazy(() => import('../components/Player.tsx'));

export function CasePage() {
  const { t, i18n } = useTranslation();
  const { setId, caseId } = useParams();
  const name = useCaseName();
  const c = getCase(caseId);
  const set = getSet(setId);
  const row = useLiveQuery(async () => (await db.cases.get(caseId ?? '')) ?? null, [caseId]);
  const best = useLiveQuery(async () => {
    const all = await db.attempts.where('[caseId+at]').between([caseId, 0], [caseId, Infinity]).toArray();
    return all.length ? Math.min(...all.map((a) => a.ms)) : null;
  }, [caseId]);
  const times = useCaseTimes();
  const choices = useChoices();
  const [learning, setLearning] = useState(false);
  const [asked, setSlot] = useSlot();
  if (!c || !set?.cases.includes(c)) return <NotFoundPage />;
  if (row === undefined || !choices || !times) return null;
  const slot = c.slots ? asked : 'fr';
  const shown = inSlot(c, slot);
  const alg = algFor(shown, choices);

  if (learning) {
    return (
      <div className="page narrow">
        <Lesson c={shown} alg={alg} onDone={async () => {
          if (!row) await db.cases.put(startReviews(c.id, c.puzzle, Date.now()));
          setLearning(false);
        }} />
      </div>
    );
  }

  const index = set.cases.indexOf(c);
  const around = [set.cases[index - 1], set.cases[index + 1]];
  return (
    <div className="page">
      <Link to={`/algs/${set.id}${slotQuery(slot)}`} className="back"><ArrowLeft size={18} aria-hidden="true" /> {t(`sets.${set.id}.title`)}</Link>
      {c.slots && <SlotPicker value={slot} onChange={setSlot} />}
      <div className="case-page">
        <section className="panel center">
          <CaseView c={shown} className="cube-large" />
          <p className="muted small">{t(slot === 'fr' ? `recognise.${c.goal}` : `slots.seen.${slot}`)}</p>
        </section>
        <section>
          <h1>{name(c)}</h1>
          <p className="row">
            <MasteryTag mastery={masteryOf(row ?? undefined)} />
            {row && (
              <span className="muted small">
                {isDue(row, Date.now()) ? t('case.dueToday') : t('case.due', { date: new Intl.DateTimeFormat(i18n.language, { day: 'numeric', month: 'long' }).format(row.due) })}
              </span>
            )}
          </p>
          <SolveAlg text={alg} pair={isPair(c)} big />
          <AlgKey text={alg} pair={isPair(c)} puzzle={c.puzzle} />
          <p className="muted">{t('case.setup')} <Alg text={setupFor(alg, c.puzzle)} /></p>
          {times.has(c.id) && (
            <p className="muted">{t('case.times', { usual: formatTime(times.get(c.id)), best: formatTime(best) })}</p>
          )}
          <div className="row">
            <button type="button" className="button primary" onClick={() => setLearning(true)}>{t(row ? 'case.relearn' : 'case.learn')}</button>
            {row ? (
              <button type="button" className="button quiet" onClick={() => confirm(t('case.confirmForget')) && void db.cases.delete(c.id)}>{t('case.forget')}</button>
            ) : (
              <button type="button" className="button" onClick={() => void db.cases.put(alreadyKnown(c.id, c.puzzle, Date.now(), index))}>{t('case.known')}</button>
            )}
          </div>
        </section>
        <section className="panel">
          <Suspense fallback={<div className="player" />}>
            <Player alg={alg} puzzle={c.puzzle} />
          </Suspense>
        </section>
        <section className="panel">
          <h2>{t('alg.choose')}</h2>
          <AlgChooser key={shown.id} c={shown} current={alg} />
        </section>
      </div>
      <nav className="around" aria-label={t('case.around')}>
        {around.map((o, i) => (o ? <Link key={o.id} to={`/algs/${set.id}/${o.id}${slotQuery(slot)}`} className="button">{i ? `${name(o)} →` : `← ${name(o)}`}</Link> : <span key={i} />))}
      </nav>
    </div>
  );
}
