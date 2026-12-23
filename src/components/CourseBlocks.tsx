import { Box, Check, RotateCcw, Shuffle, X } from 'lucide-react';
import { lazy, Suspense, useMemo, useRef, useState, type ComponentProps, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import { getCase, type Puzzle } from '../algs/catalog.ts';
import { demoStart, shownPiece, showsSticker, type Block, type Demo, type Show, type Shown } from '../courses/courses.ts';
import { actionsToAlg, drillSetup, solveStep, STEPS, type StepId } from '../courses/method.ts';
import { apply, faceOf, formatAlg, invert, SOLVED, type State } from '../cube/engine.ts';
import { kitOf } from '../cube/kit.ts';
import { algFor, useChoices } from '../lib/useData.ts';
import { CaseView, PuzzleView } from './CubeView.tsx';
import type { MoveCubeHandle } from './MoveCube.tsx';
import { isPair, LessonAlg, SolveAlg } from './SolveAlg.tsx';
import { Alg, useCaseName } from './ui.tsx';

const Player = lazy(() => import('./Player.tsx'));
const MoveCube = lazy(() => import('./MoveCube.tsx'));

/** Places of the pieces in cubing.js, and the one each fills once the cube is held yellow on top. */
const EDGES = ['UF', 'UR', 'UB', 'UL', 'DF', 'DR', 'DB', 'DL', 'FR', 'FL', 'BR', 'BL'];
const CORNERS = ['UFR', 'UBR', 'UBL', 'UFL', 'DFR', 'DFL', 'DBL', 'DBR'];
const flip = (piece: string) => [...piece].map((f) => ({ U: 'D', D: 'U', R: 'L', L: 'R' })[f] ?? f).join('');
const FACELETS: Record<Shown, ('regular' | 'ignored')[]> = {
  all: ['regular', 'regular', 'regular'],
  main: ['regular', 'ignored', 'ignored'],
  off: ['ignored', 'ignored', 'ignored'],
};
function playerMask(show: Show, puzzle: Puzzle): ComponentProps<typeof Player>['mask'] {
  if (puzzle === 'skewb') return undefined;
  const pieces = (names: string[]) => ({ pieces: names.map((n) => ({ facelets: FACELETS[shownPiece(show, flip(n))] })) });
  if (puzzle === '222') return { orbits: { CORNERS: pieces(CORNERS) } };
  return {
    orbits: { EDGES: pieces(EDGES), CORNERS: pieces(CORNERS), CENTERS: { pieces: Array.from({ length: 6 }, () => ({ facelets: ['regular' as const, 'regular' as const, 'regular' as const, 'regular' as const] })) } },
  };
}

/** Paragraphs, lists, **bold** and `moves`, which is all the lessons use. */
export function RichText({ text }: { text: string }) {
  const inline = (line: string): ReactNode[] =>
    line.split(/(\*\*[^*]+\*\*|`[^`]+`)/).map((part, i) =>
      part.startsWith('**') ? <strong key={i}>{part.slice(2, -2)}</strong>
        : part.startsWith('`') ? <Alg key={i} text={part.slice(1, -1)} />
          : part);
  return text.split('\n\n').map((part, i) => {
    const lines = part.split('\n');
    if (lines.every((l) => l.startsWith('- '))) return <ul key={i}>{lines.map((l, k) => <li key={k}>{inline(l.slice(2))}</li>)}</ul>;
    if (lines.every((l) => /^\d+\. /.test(l))) return <ol key={i}>{lines.map((l, k) => <li key={k}>{inline(l.replace(/^\d+\. /, ''))}</li>)}</ol>;
    return <p key={i}>{inline(part)}</p>;
  });
}

type Text = (id: string) => string;

export function CourseBlock({ block, puzzle, text }: { block: Block; puzzle: Puzzle; text: Text }) {
  switch (block.kind) {
    case 'text': return (
      <section className="prose">
        <h2>{text(`${block.id}.title`)}</h2>
        <RichText text={text(`${block.id}.text`)} />
      </section>
    );
    case 'moves': return <Moves moves={block.moves} puzzle={puzzle} title={text(`${block.id}.title`)} note={text(`${block.id}.text`)} />;
    case 'demo': return <DemoBlock demo={block} puzzle={puzzle} text={text} />;
    case 'cases': return <Cases title={text(`${block.id}.title`)} set={block.set} ids={block.cases} />;
    case 'drill': return <Drill step={block.step} />;
    case 'quiz': return <Quiz right={block.right} text={(id) => text(`${block.id}.${id}`)} />;
    case 'link': return <Link to={block.to} className="button">{text(`${block.id}.text`)}</Link>;
  }
}

function Picture({ state, show, puzzle, view }: { state: State; show: Show; puzzle: Puzzle; view: 'corner' | 'top' }) {
  const paint = (s: number) => (showsSticker(show, s) ? faceOf(s) : 'off');
  return (
    <span className="cube">
      <PuzzleView puzzle={puzzle} state={state} paint={paint} view={view} />
    </span>
  );
}

const Loading = () => <div className="player" />;

function DemoBlock({ demo, puzzle, text }: { demo: Demo; puzzle: Puzzle; text: Text }) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const mask = useMemo(() => playerMask(demo.show, puzzle), [demo, puzzle]);
  const setup = `${demo.after ?? ''} ${formatAlg(invert(kitOf(puzzle).parse(demo.alg)!))}`;
  return (
    <section className="panel demo">
      <Picture state={demoStart(demo, puzzle)} show={demo.show} puzzle={puzzle} view={demo.view ?? 'corner'} />
      <div className="demo-text">
        <h3>{text(`${demo.id}.title`)}</h3>
        <RichText text={text(`${demo.id}.text`)} />
        <LessonAlg text={demo.alg} puzzle={puzzle} pair={demo.show === 'low-layers'} big />
        {!open && (
          <button type="button" className="button" onClick={() => setOpen(true)}><Box size={18} aria-hidden="true" /> {t('course.play')}</button>
        )}
      </div>
      {open && (
        <Suspense fallback={<Loading />}>
          <Player alg={demo.alg} setup={setup} mask={mask} puzzle={puzzle} />
        </Suspense>
      )}
    </section>
  );
}

function Moves({ moves, puzzle, title, note }: { moves: string[]; puzzle: Puzzle; title: string; note: string }) {
  const { t } = useTranslation();
  const cube = useRef<MoveCubeHandle>(null);
  const [move, setMove] = useState<string | null>(null);
  const [moved, setMoved] = useState(false);
  return (
    <section className="panel moves">
      <h2>{title}</h2>
      <RichText text={note} />
      <div className="move-buttons" role="group" aria-label={title} translate="no">
        {moves.map((m) => <button key={m} type="button" className="button" aria-pressed={m === move} onClick={() => cube.current?.play(m)}>{m}</button>)}
      </div>
      <Suspense fallback={<Loading />}>
        <MoveCube ref={cube} puzzle={puzzle} onMove={setMove} onChange={setMoved} />
      </Suspense>
      <button type="button" className="button move-reset" disabled={!moved} onClick={() => cube.current?.reset()}>
        <RotateCcw size={18} aria-hidden="true" /> {t('course.reset')}
      </button>
    </section>
  );
}

function Cases({ title, set, ids }: { title: string; set: string; ids: string[] }) {
  const choices = useChoices();
  const name = useCaseName();
  return (
    <section>
      <h2>{title}</h2>
      <ul className="cases">
        {ids.map((id) => getCase(id)!).map((c) => (
          <li key={c.id}>
            <Link to={`/algs/${set}/${c.id}`} className="panel case">
              <CaseView c={c} />
              <span className="case-text"><strong>{name(c)}</strong><SolveAlg text={algFor(c, choices)} pair={isPair(c)} puzzle={c.puzzle} /></span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}

function Quiz({ right, text }: { right: string; text: Text }) {
  const { t } = useTranslation();
  const [answer, setAnswer] = useState<string | null>(null);
  return (
    <section className="panel question">
      <h2>{t('course.quiz')}</h2>
      <RichText text={text('question')} />
      <div className="answers" role="group" aria-label={text('question').replaceAll('`', '')}>
        {['a', 'b', 'c'].map((id) => (
          <button key={id} type="button" className="button" aria-pressed={answer === id} onClick={() => setAnswer(id)}>
            <span><RichText text={text(id)} /></span>
            {answer === id && (id === right ? <Check size={18} aria-hidden="true" /> : <X size={18} aria-hidden="true" />)}
          </button>
        ))}
      </div>
      <div aria-live="polite">
        {answer && <p className={answer === right ? 'good' : 'bad'}><strong>{t(answer === right ? 'course.right' : 'course.wrong')}</strong></p>}
        {answer === right && <RichText text={text('why')} />}
      </div>
    </section>
  );
}

/** A random position where only this step is left, with the way out on request. */
function Drill({ step }: { step: StepId }) {
  const { t } = useTranslation();
  const { puzzle } = STEPS[step];
  const [setup, setSetup] = useState(() => drillSetup(step));
  const [shown, setShown] = useState(false);
  const actions = useMemo(() => (shown ? solveStep(step, apply(SOLVED, setup)) : []), [shown, setup, step]);
  const again = () => {
    setSetup(drillSetup(step));
    setShown(false);
  };
  return (
    <section className="panel drill">
      <h2>{t('course.drill.title')}</h2>
      <p className="muted">{t('course.drill.text')}</p>
      <Alg text={setup} big />
      <p>{t(`course.drill.goal.${step}`)}</p>
      <div className="row">
        {!shown && <button type="button" className="button primary" onClick={() => setShown(true)}>{t('course.drill.show')}</button>}
        <button type="button" className="button" onClick={again}><Shuffle size={18} aria-hidden="true" /> {t('course.drill.again')}</button>
      </div>
      {shown && (
        <>
          <ol className="actions">
            {actions.map((a, i) => (
              <li key={i}>
                {a.turn && <span>{t('course.drill.turnCube')} <Alg text={a.turn} /></span>}
                {a.top && <span>{t('course.drill.turnTop')} <Alg text={a.top} /></span>}
                {a.times > 0 && <span className="action-alg"><LessonAlg text={a.alg} puzzle={puzzle} />{a.times > 1 && <strong> {t('course.drill.times', { count: a.times })}</strong>}</span>}
              </li>
            ))}
          </ol>
          <Suspense fallback={<Loading />}>
            <Player alg={actionsToAlg(actions)} setup={setup} puzzle={puzzle} />
          </Suspense>
        </>
      )}
    </section>
  );
}
