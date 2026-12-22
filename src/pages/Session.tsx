import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import { getCase, type Puzzle } from '../algs/catalog.ts';
import { Lesson } from '../components/Lesson.tsx';
import { ReviewCard } from '../components/ReviewCard.tsx';
import { Bar } from '../components/ui.tsx';
import { planDay, type ProgressMap } from '../lib/coach.ts';
import { db } from '../lib/db.ts';
import { review, startReviews, type Grade } from '../lib/review.ts';
import { useSettings } from '../lib/settings.ts';
import { algFor, useChoices, useProgress } from '../lib/useData.ts';

interface Item {
  caseId: string;
  kind: 'review' | 'lesson';
  /** Asked again in the same session after a failure. The next date is already set. */
  retry?: boolean;
}

export function SessionPage() {
  const { puzzle } = useSettings();
  const progress = useProgress();
  return progress ? <Runner key={puzzle} puzzle={puzzle} progress={progress} /> : null;
}

function Runner({ puzzle, progress }: { puzzle: Puzzle; progress: ProgressMap }) {
  const { t } = useTranslation();
  const { startStage, newPerDay, solvesPerDay } = useSettings();
  const choices = useChoices();
  // The list is made once, so that it does not change while cases are being graded.
  const [queue, setQueue] = useState<Item[]>(() => {
    const first = startStage[puzzle];
    if (!first) return [];
    const plan = planDay({ puzzle, startStage: first, progress, newPerDay, solves: [], now: Date.now() });
    return [
      ...plan.reviews.map((caseId) => ({ caseId, kind: 'review' as const })),
      ...plan.lessons.map((caseId) => ({ caseId, kind: 'lesson' as const })),
    ];
  });
  const [position, setPosition] = useState(0);
  const [tally, setTally] = useState({ reviewed: 0, learned: 0 });
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [position]);

  if (!choices) return null;
  const item = queue[position];
  const c = getCase(item?.caseId);

  if (!item || !c) {
    return (
      <div className="page narrow">
        <h1>{t(queue.length ? 'session.done' : 'session.empty')}</h1>
        {queue.length > 0 && (
          <p className="lead">
            {[tally.reviewed > 0 && t('session.reviewed', { count: tally.reviewed }), tally.learned > 0 && t('session.learned', { count: tally.learned })]
              .filter(Boolean).join(' · ')}
            <br />
            {t('session.tomorrow')}
          </p>
        )}
        <div className="row">
          <Link to="/timer" className="button primary large">{t('session.solve', { count: solvesPerDay })}</Link>
          <Link to="/" className="button large">{t('session.back')}</Link>
        </div>
      </div>
    );
  }

  const next = () => setPosition(position + 1);
  const grade = async (g: Grade) => {
    if (!item.retry) {
      const row = await db.cases.get(c.id);
      if (row) await db.cases.put(review(row, g, Date.now()));
      setTally((x) => ({ ...x, reviewed: x.reviewed + 1 }));
    }
    if (g === 'again') setQueue((q) => [...q, { ...item, retry: true }]);
    next();
  };
  const learned = async () => {
    await db.cases.put(startReviews(c.id, puzzle, Date.now()));
    setTally((x) => ({ ...x, learned: x.learned + 1 }));
    next();
  };

  return (
    <div className="page narrow">
      <div className="session-top">
        <Bar value={position} total={queue.length} label={t('session.progress')} />
        <span className="muted small">{position + 1} / {queue.length}</span>
        <Link to="/" className="small">{t('session.stop')}</Link>
      </div>
      {item.kind === 'review' ? (
        <>
          <h1 className="h2">{t(item.retry ? 'session.retry' : 'session.review')}</h1>
          <ReviewCard key={position} c={c} alg={algFor(c, choices)} onGrade={(g) => void grade(g)} />
        </>
      ) : (
        <Lesson key={position} c={c} alg={algFor(c, choices)} onDone={() => void learned()} />
      )}
    </div>
  );
}
