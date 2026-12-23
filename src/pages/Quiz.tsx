import './quiz.css';
import { useLiveQuery } from 'dexie-react-hooks';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useSearchParams } from 'react-router';
import { getSet, SETS, type AlgCase, type AlgSet } from '../algs/catalog.ts';
import { CaseView } from '../components/CubeView.tsx';
import { isPair, SolveAlg } from '../components/SolveAlg.tsx';
import { TrainTabs } from '../components/TrainTabs.tsx';
import { Bar, Segmented, useCaseName } from '../components/ui.tsx';
import { ROADMAP } from '../lib/coach.ts';
import { db, newId, type AnswerKind, type Recognition } from '../lib/db.ts';
import { canAskName, defaultKind, makeQuestion, planRound, toRevisit, usualTime, type Answer } from '../lib/quiz.ts';
import { useSettings } from '../lib/settings.ts';
import { formatTime } from '../lib/time.ts';
import { algFor, useChoices, useProgress } from '../lib/useData.ts';

const PICKS = ['learned', 'all'] as const;
type Pick = (typeof PICKS)[number];
/** Time to see that the answer was right before the next case. */
const PAUSE = 650;

export function QuizPage() {
  const { t } = useTranslation();
  const { puzzle, startStage } = useSettings();
  const [params, setParams] = useSearchParams();
  const progress = useProgress();
  const choices = useChoices();
  const history = useLiveQuery(() => db.recognitions.toArray(), []);
  const [round, setRound] = useState<{ n: number; pool: AlgCase[]; plan: AlgCase[]; before: number | null } | null>(null);

  const sets = SETS.filter((s) => s.puzzle === puzzle);
  // Without a set in the address, the one the coach is on.
  const stages = ROADMAP[puzzle];
  const coachSet = stages.slice(Math.max(0, stages.findIndex((s) => s.id === startStage[puzzle]))).find((s) => s.set)?.set;
  const asked = getSet(params.get('set') ?? '');
  const set = asked?.puzzle === puzzle ? asked : getSet(coachSet) ?? sets[0]!;
  const wantedKind = params.get('kind');
  const kind: AnswerKind = !canAskName(set.id) ? 'alg' : wantedKind === 'name' || wantedKind === 'alg' ? wantedKind : defaultKind(set.id);

  // Another set or puzzle ends the round.
  useEffect(() => setRound(null), [set.id]);
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [round?.n]);

  if (!progress || !choices || !history) return null;
  const learned = set.cases.filter((c) => progress.has(c.id));
  const pick: Pick = learned.length < 2 ? 'all' : PICKS.find((p) => p === params.get('pick')) ?? 'learned';
  const pool = pick === 'learned' ? learned : set.cases;
  const mine = history.filter((r) => r.kind === kind);

  const start = (cases: AlgCase[]) => {
    const recent = mine.filter((r) => cases.some((c) => c.id === r.caseId)).sort((a, b) => a.at - b.at).slice(-60);
    setRound({ n: (round?.n ?? 0) + 1, pool: cases, plan: planRound(cases, mine), before: usualTime(recent) });
  };

  if (round && set.cases.includes(round.plan[0]!)) {
    return <Round key={round.n} {...round} set={set} kind={kind} choices={choices} onStop={() => setRound(null)} onStart={start} onAgain={() => start(pool)} />;
  }

  const update = (patch: Record<string, string>) => setParams({ ...Object.fromEntries(params), set: set.id, ...patch }, { replace: true });
  return (
    <div className="page narrow">
      <TrainTabs />
      <h1>{t('quiz.title')}</h1>
      <p className="lead">{t('quiz.text')}</p>
      <div className="filters">
        <label className="field">
          <span>{t('train.set')}</span>
          <select value={set.id} onChange={(e) => setParams({ set: e.target.value }, { replace: true })}>
            {sets.map((s) => <option key={s.id} value={s.id}>{t(`sets.${s.id}.title`)}</option>)}
          </select>
        </label>
        {learned.length >= 2 && learned.length < set.cases.length && (
          <Segmented<Pick> label={t('train.pick')} value={pick} onChange={(p) => update({ pick: p })}
            options={PICKS.map((p) => ({ value: p, label: `${t(`train.picks.${p}`)} (${p === 'all' ? set.cases.length : learned.length})` }))} />
        )}
        {canAskName(set.id) && (
          <Segmented<AnswerKind> label={t('quiz.kind')} value={kind} onChange={(k) => update({ kind: k })}
            options={(['name', 'alg'] as const).map((k) => ({ value: k, label: t(`quiz.kinds.${k}`) }))} />
        )}
      </div>
      <div className="panel quiz-intro">
        <div className="thumbs" aria-hidden="true">{pool.slice(0, 4).map((c) => <CaseView key={c.id} c={c} />)}</div>
        <p>{t(`recognise.${pool[0]!.goal}`)}</p>
        <button type="button" className="button primary large" onClick={() => start(pool)}>{t('quiz.start')}</button>
        <p className="muted small">{t('quiz.count', { count: planRound(pool, []).length })}</p>
      </div>
    </div>
  );
}

interface RoundProps {
  pool: AlgCase[];
  plan: AlgCase[];
  /** Usual time on these cases before the round. */
  before: number | null;
  set: AlgSet;
  kind: AnswerKind;
  choices: ReadonlyMap<string, string>;
  onStop: () => void;
  onStart: (cases: AlgCase[]) => void;
  onAgain: () => void;
}

function Round({ pool, plan, before, set, kind, choices, onStop, onStart, onAgain }: RoundProps) {
  const { t } = useTranslation();
  const name = useCaseName();
  const [answers, setAnswers] = useState<Answer[]>([]);
  const [position, setPosition] = useState(0);
  const answer = useCallback((a: Answer) => {
    setAnswers((all) => [...all, a]);
    const row: Recognition = { id: newId(), caseId: a.c.id, at: Date.now(), ms: a.ms, ok: a.ok, kind };
    void db.recognitions.add(row);
  }, [kind]);
  const next = useCallback(() => setPosition((p) => p + 1), []);

  const c = plan[position];
  if (c) {
    return (
      <div className="page narrow quiz">
        <div className="session-top">
          <Bar value={answers.length} total={plan.length} label={t('quiz.progress')} />
          <span className="muted small">{position + 1} / {plan.length}</span>
          <button type="button" className="link" onClick={onStop}>{t('quiz.stop')}</button>
        </div>
        <QuestionCard key={position} c={c} pool={pool} set={set} kind={kind} choices={choices} onAnswer={answer} onNext={next} />
      </div>
    );
  }

  const right = answers.filter((a) => a.ok).length;
  const usual = usualTime(answers);
  const revisit = toRevisit(answers);
  return (
    <div className="page narrow">
      <h1>{t('quiz.done')}</h1>
      <dl className="tiles">
        <div className="panel tile"><dt>{t('quiz.score')}</dt><dd>{t('quiz.scoreValue', { n: right, total: answers.length })}</dd></div>
        <div className="panel tile">
          <dt>{t('quiz.time')}</dt>
          <dd>
            {usual === null ? '–' : t('quiz.seconds', { time: formatTime(usual) })}
            {before !== null && <span className="muted small">{t('quiz.before', { time: formatTime(before) })}</span>}
          </dd>
        </div>
      </dl>
      {revisit.length ? (
        <section>
          <h2>{t('quiz.revisit')}</h2>
          <p className="muted small">{t('quiz.revisitText')}</p>
          <ul className="cases quiz-revisit">
            {revisit.map((r) => (
              <li key={r.id}>
                <Link to={`/algs/${set.id}/${r.id}`} className="panel case">
                  <CaseView c={r} />
                  <span className="case-text"><strong>{name(r)}</strong><SolveAlg text={algFor(r, choices)} pair={isPair(r)} puzzle={r.puzzle} /></span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      ) : <p className="lead">{t('quiz.perfect')}</p>}
      <div className="row">
        {revisit.length > 0 && (
          <button type="button" className="button primary large" onClick={() => onStart(revisit)}>{t('quiz.redo', { count: revisit.length })}</button>
        )}
        <button type="button" className={`button large ${revisit.length ? '' : 'primary'}`} onClick={onAgain}>{t('quiz.again')}</button>
        <button type="button" className="button quiet" onClick={onStop}>{t('quiz.change')}</button>
      </div>
    </div>
  );
}

function QuestionCard({ c, pool, set, kind, choices, onAnswer, onNext }: {
  c: AlgCase;
  pool: AlgCase[];
  set: AlgSet;
  kind: AnswerKind;
  choices: ReadonlyMap<string, string>;
  onAnswer: (a: Answer) => void;
  onNext: () => void;
}) {
  const { t } = useTranslation();
  const name = useCaseName();
  const [question] = useState(() => makeQuestion(c, pool, set.cases));
  const [given, setGiven] = useState<{ choice: AlgCase | null; ms: number } | null>(null);
  const shownAt = useRef(0);
  const nextButton = useRef<HTMLButtonElement>(null);
  const ok = given?.choice === c;
  const label = (o: AlgCase) => (kind === 'name' ? name(o) : <SolveAlg text={algFor(o, choices)} pair={isPair(o)} puzzle={o.puzzle} />);

  // The clock starts once the picture is on screen.
  useEffect(() => {
    const frame = requestAnimationFrame((now) => (shownAt.current = now));
    return () => cancelAnimationFrame(frame);
  }, []);

  const give = useCallback((choice: AlgCase | null) => {
    if (given || !shownAt.current) return;
    const ms = Math.max(0, Math.round(performance.now() - shownAt.current));
    setGiven({ choice, ms });
    onAnswer({ c, ms, ok: choice === c });
  }, [given, c, onAnswer]);

  useEffect(() => {
    if (!given) return;
    if (ok) {
      const timer = setTimeout(onNext, PAUSE);
      return () => clearTimeout(timer);
    }
    nextButton.current?.focus({ preventScroll: true });
    nextButton.current?.scrollIntoView({ block: 'nearest' });
  }, [given, ok, onNext]);

  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.repeat || e.metaKey || e.ctrlKey || e.altKey) return;
      const choice = question.choices[Number(e.key) - 1];
      if (choice) give(choice);
      else if (e.key === '0') give(null);
    };
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  }, [question, give]);

  return (
    <>
      <h1 className="h2 center">{t(`quiz.ask.${kind}`)}</h1>
      <div role="img" aria-label={t('quiz.picture')}><CaseView c={c} state={question.state} className="cube-large" /></div>
      <div className="quiz-choices">
        {question.choices.map((o, i) => (
          <button key={o.id} type="button" className={`button ${given && o === c ? 'is-right' : ''} ${given && o === given.choice && !ok ? 'is-wrong' : ''}`}
            aria-disabled={given ? true : undefined} onClick={() => give(o)}>
            <kbd>{i + 1}</kbd><span>{label(o)}</span>
          </button>
        ))}
      </div>
      <p role="status" className={`center quiz-status ${ok ? 'good' : 'bad'}`}>
        {given && (ok ? t('quiz.right', { time: formatTime(given.ms) }) : t('quiz.wrong', { name: name(c) }))}
      </p>
      {!given && <button type="button" className="button quiet quiz-unknown" onClick={() => give(null)}>{t('quiz.unknown')} <kbd>0</kbd></button>}
      {given && !ok && (
        <section className="panel quiz-compare">
          <div className="row">
            {[{ o: c, title: t('quiz.answer') }, ...(given.choice ? [{ o: given.choice, title: t('quiz.yours') }] : [])].map(({ o, title }) => (
              <figure key={o.id}>
                <CaseView c={o} />
                <figcaption><span className="muted small">{title}</span><strong>{name(o)}</strong><SolveAlg text={algFor(o, choices)} pair={isPair(o)} puzzle={o.puzzle} /></figcaption>
              </figure>
            ))}
          </div>
          <p className="muted small">{t(`recognise.${c.goal}`)}</p>
          <button ref={nextButton} type="button" className="button primary" onClick={onNext}>{t('quiz.next')} <kbd>↵</kbd></button>
        </section>
      )}
    </>
  );
}
