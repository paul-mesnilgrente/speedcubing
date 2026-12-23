import { useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { countTurns, practiceSetup, type AlgCase } from '../algs/catalog.ts';
import { db, newId } from '../lib/db.ts';
import { suggestGrade, type Grade } from '../lib/review.ts';
import { formatTime } from '../lib/time.ts';
import { CaseView } from './CubeView.tsx';
import { isPair, SolveAlg } from './SolveAlg.tsx';
import { TimerPad } from './TimerPad.tsx';
import { Alg, useCaseName } from './ui.tsx';

const GRADES: Grade[] = ['again', 'hard', 'good'];

/**
 * One timed attempt at a case: set it up, solve it from memory, then see the answer.
 * With `onGrade` the user says how it went; with `onNext` they just carry on.
 */
export function ReviewCard({ c, alg, onGrade, onNext }: {
  c: AlgCase;
  alg: string;
  onGrade?: (grade: Grade) => void;
  onNext?: () => void;
}) {
  const { t } = useTranslation();
  const name = useCaseName();
  const setup = useMemo(() => practiceSetup(c, alg, true), [c, alg]);
  const [time, setTime] = useState<number | null>(null);
  const [revealed, setRevealed] = useState(false);
  const answered = time !== null || revealed;
  // Looking at the answer first means the case is not known yet.
  const suggested: Grade = time === null ? 'again' : suggestGrade(time, countTurns(alg, c.puzzle));

  useEffect(() => {
    if (!answered) return;
    const key = (e: KeyboardEvent) => {
      if (e.repeat || e.metaKey || e.ctrlKey || e.altKey) return;
      const grade = GRADES[Number(e.key) - 1];
      if (onGrade && grade) onGrade(grade);
      else if (e.key === 'Enter') {
        e.preventDefault();
        if (onGrade) onGrade(suggested);
        else onNext?.();
      }
    };
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  }, [answered, onGrade, onNext, suggested]);

  return (
    <div className="review">
      <section className="panel setup">
        <h2 className="label">{t('practice.setup')}</h2>
        <Alg text={setup} big />
        <p className="muted small">{t(c.puzzle === 'skewb' ? 'practice.holdSkewb' : 'practice.hold')}</p>
      </section>
      {!answered ? (
        <>
          <TimerPad
            shown={formatTime(0)}
            onStop={(ms) => {
              setTime(ms);
              void db.attempts.add({ id: newId(), caseId: c.id, at: Date.now(), ms });
            }}
          />
          <button type="button" className="button quiet" onClick={() => setRevealed(true)}>{t('practice.reveal')}</button>
        </>
      ) : (
        <section className="panel answer">
          <CaseView c={c} />
          <div className="answer-text">
            <h2>{name(c)}</h2>
            {time !== null && <p className="answer-time">{formatTime(time)}</p>}
            <SolveAlg text={alg} pair={isPair(c)} puzzle={c.puzzle} big />
          </div>
          {onGrade ? (
            <div className="grades">
              <p>{t('practice.howWas')}</p>
              <div className="row">
                {GRADES.map((g, i) => (
                  <button key={g} type="button" className={`button ${g === suggested ? 'primary' : ''}`} onClick={() => onGrade(g)}>
                    {t(`grades.${g}`)} <kbd>{i + 1}</kbd>
                  </button>
                ))}
              </div>
            </div>
          ) : (
            <button type="button" className="button primary" onClick={onNext}>{t('practice.next')} <kbd>↵</kbd></button>
          )}
        </section>
      )}
    </div>
  );
}
