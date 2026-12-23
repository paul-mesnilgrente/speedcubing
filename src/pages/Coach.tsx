import { ArrowRight, BookOpenText, Check, GraduationCap, RotateCcw, Timer } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import { getCase, PUZZLE_NAMES } from '../algs/catalog.ts';
import { Bar, useCaseName } from '../components/ui.tsx';
import { CaseView } from '../components/CubeView.tsx';
import { advise, casesOfStage, LEVELS, planDay, ROADMAP, type Advice, type Stage } from '../lib/coach.ts';
import { nextLesson } from '../courses/courses.ts';
import { useSettings } from '../lib/settings.ts';
import { formatTime } from '../lib/time.ts';
import { useCaseTimes, usePuzzleSolves, useProgress } from '../lib/useData.ts';

export function CoachPage() {
  const { puzzle, startStage } = useSettings();
  return startStage[puzzle] ? <Today key={puzzle} startStage={startStage[puzzle]} /> : <Welcome key={puzzle} />;
}

function Welcome() {
  const { t } = useTranslation();
  const { puzzle, setFor } = useSettings();
  return (
    <div className="page narrow">
      <h1>{t('welcome.title', { puzzle: PUZZLE_NAMES[puzzle] })}</h1>
      <p className="lead">{t('welcome.text')}</p>
      <div className="levels">
        {LEVELS[puzzle].map((l) => (
          <button key={l.id} type="button" className="panel level" onClick={() => setFor('startStage', puzzle, l.stage)}>
            <strong>{t(`levels.${puzzle}.${l.id}.title`)}</strong>
            <span className="muted">{t(`levels.${puzzle}.${l.id}.text`)}</span>
            <ArrowRight size={20} aria-hidden="true" />
          </button>
        ))}
      </div>
      <p className="muted">{t('welcome.free')}</p>
    </div>
  );
}

function Today({ startStage }: { startStage: string }) {
  const { t } = useTranslation();
  const { puzzle, newPerDay, solvesPerDay, lessonsDone, setFor } = useSettings();
  const progress = useProgress();
  const solves = usePuzzleSolves(puzzle);
  const times = useCaseTimes();
  if (!progress || !solves || !times) return null;

  const plan = planDay({ puzzle, startStage, progress, newPerDay, solves, now: Date.now() });
  const own = new Map([...times].filter(([id]) => getCase(id)?.puzzle === puzzle));
  const advice = advise(plan, solves, own, new Map([...progress].filter(([, p]) => p.puzzle === puzzle)));
  const { current } = plan;
  const reading = current && !current.stage.set ? current.stage : null;
  const algWork = plan.reviews.length + plan.lessons.length;
  const solvesLeft = Math.max(0, solvesPerDay - plan.solvesToday);
  const finished = !algWork && !solvesLeft && !reading;

  return (
    <div className="page coach">
      <section className="today">
        <h1>{t(finished ? 'today.finished' : 'today.title')}</h1>
        <AdviceText advice={advice} />
        <ul className="tasks">
          {reading && (
            <li className="panel task">
              <BookOpenText aria-hidden="true" />
              <div>
                <strong>{t(`stages.${reading.id}.title`)}</strong>
                <span className="muted">{t(`stages.${reading.id}.text`)}</span>
              </div>
              <div className="row">
                <Link className="button primary" to={`/learn/${nextLesson(puzzle, lessonsDone, 'beginner')?.id ?? reading.lesson}`}>{t('today.openCourse')}</Link>
                <button type="button" className="button" onClick={() => setFor('startStage', puzzle, nextStage(puzzle, reading))}>
                  {t('today.canDo')}
                </button>
              </div>
            </li>
          )}
          <Task done={!plan.reviews.length} icon={<RotateCcw aria-hidden="true" />} title={t('today.reviews', { count: plan.reviews.length })} text={t('today.reviewsText')} />
          {!reading && current && (
            <Task done={!plan.lessons.length} icon={<GraduationCap aria-hidden="true" />}
              title={plan.lessons.length ? t('today.lessons', { count: plan.lessons.length }) : t(plan.learnedToday ? 'today.lessonsDone' : 'today.lessonsPaused')}
              text={t(`stages.${current.stage.id}.title`)}
            >
              <span className="thumbs">
                {plan.lessons.slice(0, 4).map((id) => <CaseView key={id} c={getCase(id)!} />)}
              </span>
            </Task>
          )}
          <Task done={!solvesLeft} icon={<Timer aria-hidden="true" />} title={t('today.solves', { n: Math.min(plan.solvesToday, solvesPerDay), total: solvesPerDay })} text={t('today.solvesText')} />
        </ul>
        {algWork > 0 ? (
          <Link to="/session" className="button primary large">{t('today.start')} <ArrowRight size={20} aria-hidden="true" /></Link>
        ) : (
          <Link to="/timer" className="button primary large">{t(finished ? 'today.more' : 'today.toTimer')} <ArrowRight size={20} aria-hidden="true" /></Link>
        )}
      </section>

      <section className="roadmap">
        <h2>{t('roadmap.title')}</h2>
        <ol>
          {plan.stages.map(({ stage, state, learned, mastered, total }) => (
            <li key={stage.id} className={state} aria-current={state === 'current' ? 'step' : undefined}>
              <span className="dot">{state === 'done' && <Check size={14} aria-hidden="true" />}</span>
              <div>
                <strong>{t(`stages.${stage.id}.title`)}</strong>
                {state === 'current' && <p className="muted">{t(`stages.${stage.id}.text`)}</p>}
                {total > 0 && (
                  <>
                    {state !== 'next' && <Bar value={learned} mastered={mastered} total={total} label={t(`stages.${stage.id}.title`)} />}
                    <span className="muted small">{t('roadmap.learned', { n: learned, total })}</span>
                  </>
                )}
                <div className="links">
                  {stage.lesson && <Link to={`/learn/${stage.lesson}`}>{t('roadmap.lesson')}</Link>}
                  {stage.set && <Link to={`/algs/${stage.set}`}>{t('roadmap.see')}</Link>}
                  {state !== 'current' && learned < Math.max(1, casesOfStage(stage).length) && (
                    <button type="button" className="link" onClick={() => setFor('startStage', puzzle, stage.id)}>{t('roadmap.work')}</button>
                  )}
                </div>
              </div>
            </li>
          ))}
        </ol>
        <button type="button" className="link" onClick={() => setFor('startStage', puzzle, null)}>{t('roadmap.level')}</button>
      </section>
    </div>
  );
}

function nextStage(puzzle: keyof typeof ROADMAP, stage: Stage): string {
  const stages = ROADMAP[puzzle];
  return stages[Math.min(stages.length - 1, stages.findIndex((s) => s.id === stage.id) + 1)]!.id;
}

function Task({ done, icon, title, text, children }: {
  done: boolean; icon: React.ReactNode; title: string; text: string; children?: React.ReactNode;
}) {
  return (
    <li className={`panel task${done ? ' is-done' : ''}`}>
      {done ? <Check aria-hidden="true" /> : icon}
      <div>
        <strong>{title}</strong>
        <span className="muted">{text}</span>
      </div>
      {children}
    </li>
  );
}

function AdviceText({ advice }: { advice: Advice }) {
  const { t } = useTranslation();
  const name = useCaseName();
  if (advice.id === 'weakCase') {
    const c = getCase(advice.caseId);
    if (!c) return null;
    return (
      <p className="lead">
        {t('advice.weakCase', { name: name(c), time: formatTime(advice.ms) })}{' '}
        <Link to="/train?pick=weak">{t('advice.trainWeak')}</Link>
      </p>
    );
  }
  const values = 'before' in advice ? { before: formatTime(advice.before), now: formatTime(advice.now) } : {};
  return <p className="lead">{t(`advice.${advice.id}`, values)}</p>;
}
