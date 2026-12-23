import { Check } from 'lucide-react';
import { lazy, Suspense, useEffect, useEffectEvent, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { practiceSetup, progressId, setupFor, type AlgCase } from '../algs/catalog.ts';
import { db, newId } from '../lib/db.ts';
import { formatTime } from '../lib/time.ts';
import { AlgChooser } from './AlgChooser.tsx';
import { CaseView } from './CubeView.tsx';
import { isPair, SolveAlg } from './SolveAlg.tsx';
import { TimerPad } from './TimerPad.tsx';
import { Alg, useCaseName } from './ui.tsx';

const Player = lazy(() => import('./Player.tsx'));
const STEPS = ['discover', 'follow', 'recall'] as const;
const REPEATS = 3;

/** Teaches one case in three steps: watch, do it with the moves in view, then from memory. */
export function Lesson({ c, alg, onDone }: { c: AlgCase; alg: string; onDone: () => void }) {
  const { t } = useTranslation();
  const name = useCaseName();
  const [step, setStep] = useState<(typeof STEPS)[number]>('discover');
  const [count, setCount] = useState(0);
  const [time, setTime] = useState<number | null>(null);
  const [peek, setPeek] = useState(false);
  const [round, setRound] = useState(0);
  const setup = useMemo(() => practiceSetup(c, alg, false), [c, alg, round]);

  const go = (next: (typeof STEPS)[number]) => {
    setStep(next);
    setCount(0);
    setTime(null);
    setPeek(false);
    window.scrollTo({ top: 0 });
  };
  const followed = () => (count + 1 >= REPEATS ? go('recall') : setCount(count + 1));
  const recalled = (success: boolean) => {
    if (success && count + 1 >= REPEATS) return onDone();
    setCount(success ? count + 1 : 0);
    setTime(null);
    setPeek(false);
    setRound(round + 1);
  };

  const onKey = useEffectEvent((e: KeyboardEvent) => {
    if (e.repeat || e.key !== 'Enter' || (e.target instanceof HTMLElement && e.target.closest('input, a, button, summary'))) return;
    e.preventDefault();
    if (step === 'discover') go('follow');
    else if (step === 'follow') followed();
    else if (time !== null) recalled(true);
  });
  useEffect(() => {
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  return (
    <div className="lesson">
      <ol className="steps" aria-label={t('lesson.steps')}>
        {STEPS.map((s, i) => (
          <li key={s} aria-current={s === step ? 'step' : undefined} className={STEPS.indexOf(step) > i ? 'done' : ''}>
            <span>{STEPS.indexOf(step) > i ? <Check size={14} aria-hidden="true" /> : i + 1}</span> {t(`lesson.${s}.title`)}
          </li>
        ))}
      </ol>
      <h1>{name(c)}</h1>
      <p className="lead">{t(`lesson.${step}.text`, { count: REPEATS })}</p>

      {step === 'discover' && (
        <>
          <div className="discover">
            <section className="panel center">
              <CaseView c={c} className="cube-large" />
              <p className="muted small">{t(c.slot ? `slots.seen.${c.slot}` : `recognise.${c.goal}`)}</p>
            </section>
            <section className="panel">
              <Suspense fallback={<div className="player" />}>
                <Player alg={alg} puzzle={c.puzzle} />
              </Suspense>
              <SolveAlg text={alg} pair={isPair(c)} puzzle={c.puzzle} big />
            </section>
          </div>
          <details className="panel">
            <summary>{t('alg.change')}</summary>
            <AlgChooser c={c} current={alg} />
          </details>
          <button type="button" className="button primary large" onClick={() => go('follow')}>{t('lesson.discover.done')}</button>
        </>
      )}

      {step === 'follow' && (
        <section className="panel follow">
          <h2 className="label">{t('practice.setup')}</h2>
          <Alg text={setupFor(alg, c.puzzle)} />
          <h2 className="label">{t('lesson.follow.solve')}</h2>
          <SolveAlg text={alg} pair={isPair(c)} puzzle={c.puzzle} big />
          <Repeats done={count} />
          <button type="button" className="button primary large" onClick={followed}>{t('lesson.follow.done', { n: count + 1, total: REPEATS })}</button>
          <p className="muted small">{t('lesson.follow.loop')}</p>
        </section>
      )}

      {step === 'recall' && (
        <>
          <section className="panel setup">
            <h2 className="label">{t('practice.setup')}</h2>
            <Alg text={setup} big />
            <p className="muted small">{t(c.puzzle === 'skewb' ? 'practice.holdSkewb' : 'practice.hold')}</p>
          </section>
          <Repeats done={count} />
          {time === null ? (
            <>
              <TimerPad
                key={round}
                shown={formatTime(0)}
                onStop={(ms) => {
                  setTime(ms);
                  void db.attempts.add({ id: newId(), caseId: progressId(c), at: Date.now(), ms });
                }}
              />
              {peek ? <p className="center"><SolveAlg text={alg} pair={isPair(c)} puzzle={c.puzzle} big /></p> : (
                <button type="button" className="button quiet" onClick={() => setPeek(true)}>{t('lesson.recall.peek')}</button>
              )}
            </>
          ) : (
            <section className="panel center">
              <p className="answer-time">{formatTime(time)}</p>
              <SolveAlg text={alg} pair={isPair(c)} puzzle={c.puzzle} big />
              <div className="row">
                <button type="button" className="button" onClick={() => recalled(false)}>{t('lesson.recall.failed')}</button>
                <button type="button" className="button primary" onClick={() => recalled(!peek)}>
                  {t(peek ? 'lesson.recall.again' : 'lesson.recall.passed')}
                </button>
              </div>
              <button type="button" className="button quiet" onClick={() => go('follow')}>{t('lesson.recall.back')}</button>
            </section>
          )}
        </>
      )}
    </div>
  );
}

function Repeats({ done }: { done: number }) {
  const { t } = useTranslation();
  return (
    <div className="repeats" role="img" aria-label={t('lesson.progress', { n: done, total: REPEATS })}>
      {Array.from({ length: REPEATS }, (_, i) => <span key={i} className={i < done ? 'on' : ''} />)}
    </div>
  );
}
