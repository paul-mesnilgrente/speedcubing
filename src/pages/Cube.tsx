import { Delete, Palette, Shuffle } from 'lucide-react';
import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useSearchParams } from 'react-router';
import { getCase, PUZZLES, type Puzzle } from '../algs/catalog.ts';
import { WHITE_TOP } from '../components/CubeView.tsx';
import { Painter, Swatches } from '../components/Painter.tsx';
import type { ReplayHandle } from '../components/Replay.tsx';
import { readingLesson } from '../components/SolveAlg.tsx';
import { Segmented, useCaseName } from '../components/ui.tsx';
import { analyse } from '../cube/analyse.ts';
import { formatAlg, formatMove, SOLVED, type Face, type Move, type State } from '../cube/engine.ts';
import { kitOf } from '../cube/kit.ts';
import { movesOf, solveCfop, solveOrtega, solveSkewb, turnsIn, type Step, type StepKind } from '../cube/method.ts';
import { scrambleTo, shortSolution } from '../cube/shortest.ts';
import { db, type Solve } from '../lib/db.ts';
import { nextScramble } from '../lib/scramble.ts';
import { useSettings } from '../lib/settings.ts';
import { finalTime, formatTime } from '../lib/time.ts';
import { useChoices } from '../lib/useData.ts';

const Replay = lazy(() => import('../components/Replay.tsx'));

type Mode = 'method' | 'short' | 'own';
type Shown = Omit<Step, 'kind'> & { kind: StepKind | 'rest' | 'all' };
interface Start {
  scramble: string;
  moves: string;
  solve: Solve | null;
}

const NOTHING: Start = { scramble: '', moves: '', solve: null };

/** The user's own moves are written as in algorithms, which only makes a difference on a skewb. */
const readOwn = (text: string, puzzle: Puzzle): Move[] | null =>
  puzzle === 'skewb' ? kitOf(puzzle).parse(text) : kitOf(puzzle).readScramble(text);

/** Opens a solve of the timer (?solve=), a scramble (?cube=&scramble=&moves=), or a random scramble. */
export function CubePage() {
  const { puzzle, set } = useSettings();
  const [params] = useSearchParams();
  const [start, setStart] = useState<(Start & { puzzle: Puzzle }) | null>(null);
  const asked = useRef(params);

  useEffect(() => {
    let stop = false;
    void (async () => {
      const p = asked.current;
      const solve = (await db.solves.get(p.get('solve') ?? '').catch(() => undefined)) ?? null;
      if (stop) return;
      const wanted = solve?.puzzle ?? PUZZLES.find((x) => x === p.get('cube')) ?? puzzle;
      if (wanted !== puzzle) set({ puzzle: wanted });
      setStart({ puzzle: wanted, solve, scramble: solve?.scramble ?? p.get('scramble') ?? '', moves: solve?.solution ?? p.get('moves') ?? '' });
    })();
    return () => void (stop = true);
    // Only what the page was opened with counts. Afterwards the page writes the address itself.
  }, []);

  if (!start) return null;
  return <Workshop key={puzzle} puzzle={puzzle} start={start.puzzle === puzzle ? start : NOTHING} />;
}

function Workshop({ puzzle, start }: { puzzle: Puzzle; start: Start }) {
  const { t } = useTranslation();
  const [, setParams] = useSearchParams();
  const kit = kitOf(puzzle);
  const [scramble, setScramble] = useState(() => (kit.readScramble(start.scramble) ? start.scramble : ''));
  const [text, setText] = useState(start.scramble);
  const [bad, setBad] = useState(Boolean(start.scramble) && !kit.readScramble(start.scramble));
  const [failed, setFailed] = useState(false);
  const [painting, setPainting] = useState(false);
  const [solve, setSolve] = useState(start.solve);
  const [mode, setMode] = useState<Mode>(start.solve || start.moves ? 'own' : 'method');
  const [own, setOwn] = useState(start.moves);
  const [typed, setTyped] = useState(false);
  const [solution, setSolution] = useState<Shown[] | null>(null);
  const [at, setAt] = useState(-1);
  const player = useRef<ReplayHandle>(null);
  const request = useRef(0);

  const state = useMemo(() => kit.apply(SOLVED, kit.readScramble(scramble) ?? []), [scramble, kit]);
  const change = useCallback((next: string) => {
    request.current++;
    setScramble(next);
    setText(next);
    setBad(false);
    setFailed(false);
    setPainting(false);
    setSolve(null);
    setOwn('');
    setTyped(false);
  }, []);
  /** Uses the scramble once it is ready, unless the user has asked for something else since. */
  const wait = useCallback((next: Promise<string>) => {
    const id = ++request.current;
    setFailed(false);
    next.then((s) => request.current === id && change(s), () => request.current === id && setFailed(true));
  }, [change]);
  useEffect(() => {
    if (!start.scramble) wait(nextScramble(puzzle));
    return () => void request.current++;
  }, [puzzle, start, wait]);

  useEffect(() => {
    if (solve) setParams({ solve: solve.id }, { replace: true });
    else if (scramble) setParams({ cube: puzzle, scramble, ...(own && { moves: own }) }, { replace: true });
  }, [solve, scramble, own, puzzle, setParams]);

  const ownMoves = useMemo(() => readOwn(own, puzzle), [own, puzzle]);
  const replayed = useMemo(() => analyse(state, ownMoves ?? [], puzzle), [state, ownMoves, puzzle]);
  const steps: Shown[] = mode === 'own'
    ? [...replayed.steps, ...(replayed.rest.length ? [{ kind: 'rest' as const, moves: replayed.rest }] : [])]
    : (solution ?? []);
  const moves = movesOf(steps);

  const writeOwn = (next: string) => {
    setOwn(next);
    setTyped(true);
    if (solve && readOwn(next, puzzle)) void db.solves.update(solve.id, { solution: next });
  };
  const submit = () => {
    const wanted = kit.readScramble(text);
    if (!wanted?.length) setBad(true);
    else change(kit.writeScramble(wanted));
  };

  return (
    <div className="page">
      <header>
        <h1>{t('cube.title')}</h1>
        <p className="lead">{t('cube.lead')}</p>
      </header>
      <div className={painting ? 'cube-page is-painting' : 'cube-page'}>
        <section className="panel cube-stage" aria-label={t('cube.title')}>
          <Suspense fallback={<div className="player" />}>
            <Replay ref={player} puzzle={puzzle} setup={scramble} alg={formatAlg(moves)} atEnd={mode === 'own' && typed} onMove={setAt} />
          </Suspense>
        </section>

        <div className="cube-side">
          <section className="panel">
            {painting ? (
              <Painter puzzle={puzzle} onDone={(s) => { setPainting(false); wait(scrambleTo(s, puzzle)); }} onCancel={() => setPainting(false)} />
            ) : (
              <form className="own" onSubmit={(e) => { e.preventDefault(); submit(); }}>
                <label htmlFor="scramble" className="h2">{t('cube.scramble')}</label>
                <div className="row">
                  <input id="scramble" value={text} onChange={(e) => { setText(e.target.value); setBad(false); }} autoCapitalize="off" autoComplete="off" spellCheck={false} translate="no" />
                  <button type="submit" className="button" disabled={text === scramble}>{t('cube.apply')}</button>
                </div>
                <p className="muted small">{t('cube.hold')}</p>
                <p role="alert" className="bad">{bad ? t(`cube.badScramble.${puzzle}`) : failed && t('cube.failed')}</p>
                <div className="row">
                  <button type="button" className="button" onClick={() => wait(nextScramble(puzzle))}><Shuffle size={18} aria-hidden="true" /> {t('cube.random')}</button>
                  <button type="button" className="button" onClick={() => setPainting(true)}><Palette size={18} aria-hidden="true" /> {t('cube.paint')}</button>
                </div>
              </form>
            )}
          </section>

          {!painting && <section className="panel cube-moves">
            <Segmented label={t('cube.mode')} value={mode} onChange={(m) => { setSolution(null); setMode(m); }}
              options={(['method', 'short', 'own'] as const).map((m) => ({ value: m, label: t(`cube.modes.${m}`) }))} />
            {mode === 'own' ? (
              <OwnMoves text={own} puzzle={puzzle} valid={ownMoves !== null} solved={replayed.solved} solve={solve} onChange={writeOwn} />
            ) : (
              <Finder key={mode} mode={mode} state={state} puzzle={puzzle} ready={Boolean(scramble)} onFound={setSolution} />
            )}
            <Steps steps={steps} at={at} ms={mode === 'own' && replayed.solved && solve?.penalty !== 'dnf' ? solve?.ms : undefined} onPick={(i) => player.current?.goTo(i)} />
          </section>}
        </div>
      </div>
    </div>
  );
}

/** Looks for a solution in the background, and shows what can be changed about it. */
function Finder({ mode, state, puzzle, ready, onFound }: {
  mode: 'method' | 'short';
  state: State;
  puzzle: Puzzle;
  ready: boolean;
  onFound: (found: Shown[] | null) => void;
}) {
  const { t } = useTranslation();
  const choices = useChoices();
  const { startStage } = useSettings();
  const [colour, setColour] = useState<Face>('U');
  const [looks, setLooks] = useState<'four' | 'two'>(startStage['333'] === 'oll' ? 'two' : 'four');
  const [status, setStatus] = useState<'searching' | 'found' | 'failed'>('searching');
  const [tries, setTries] = useState(0);
  const solved = kitOf(puzzle).isSolved(state);

  useEffect(() => {
    onFound(null);
    setStatus('searching');
    if (!ready || !choices) return;
    let stop = false;
    const find = async (): Promise<Shown[]> => {
      if (mode === 'method') return puzzle === 'skewb' ? solveSkewb(state, { colour, choices }) : puzzle === '222' ? solveOrtega(state, { colour, choices }) : solveCfop(state, { colour, lastLayer: looks, choices });
      const moves = await shortSolution(state, puzzle);
      return moves.length ? [{ kind: 'all', moves }] : [];
    };
    // Lets the page show that a search is going on, since it can keep a phone busy for a moment.
    const timer = setTimeout(() => {
      find().then(
        (steps) => {
          if (stop) return;
          onFound(steps);
          setStatus('found');
        },
        () => !stop && setStatus('failed'),
      );
    }, 30);
    return () => {
      stop = true;
      clearTimeout(timer);
    };
  }, [mode, state, puzzle, ready, choices, colour, looks, tries, onFound]);

  return (
    <>
      <p className="muted small">{t(mode === 'method' ? `cube.methodText.${puzzle}` : `cube.shortText.${puzzle}`)}</p>
      {puzzle === 'skewb' && <SkewbLetters />}
      {mode === 'method' && (
        <div className="filters">
          <div className="field"><span>{t(`cube.firstColour.${puzzle}`)}</span>
            <Swatches label={t(`cube.firstColour.${puzzle}`)} value={colour} onChange={setColour} />
          </div>
          {puzzle === '333' && (
            <div className="field"><span>{t('cube.lastLayer')}</span>
              <Segmented label={t('cube.lastLayer')} value={looks} onChange={setLooks}
                options={(['four', 'two'] as const).map((l) => ({ value: l, label: t(`cube.looks.${l}`) }))} />
            </div>
          )}
        </div>
      )}
      <div role="status">
        {status === 'searching' && <p className="muted">{t('cube.searching')}</p>}
        {status === 'found' && solved && <p>{t('cube.solved')}</p>}
        {status === 'failed' && (
          <div className="row"><p className="bad">{t('cube.failed')}</p><button type="button" className="button" onClick={() => setTries(tries + 1)}>{t('cube.retry')}</button></div>
        )}
      </div>
    </>
  );
}

/** Solutions of a skewb are not written with the letters of scrambles. */
function SkewbLetters() {
  const { t } = useTranslation();
  return <p className="muted small">{t('cube.skewbLetters')} <Link to={readingLesson('skewb')}>{t('read.more')}</Link></p>;
}

const KEYS: Record<Puzzle, string[]> = {
  '333': ['U', 'R', 'F', 'D', 'L', 'B', 'u', 'r', 'f', 'd', 'l', 'b', 'M', 'E', 'S', 'x', 'y', 'z'],
  '222': ['U', 'R', 'F', 'D', 'L', 'B', 'x', 'y', 'z'],
  skewb: ['F', 'R', 'B', 'L', 'f', 'r', 'b', 'l', 'x', 'y', 'z'],
};

function OwnMoves({ text, puzzle, valid, solved, solve, onChange }: {
  text: string;
  puzzle: Puzzle;
  valid: boolean;
  solved: boolean;
  solve: Solve | null;
  onChange: (text: string) => void;
}) {
  const { t } = useTranslation();
  const moves = valid ? kitOf(puzzle).parse(text)! : null;
  const last = moves?.at(-1);
  const replaceLast = (...next: Move[]) => moves && onChange(formatAlg([...moves.slice(0, -1), ...next]));
  /** A second press goes back to the plain move. */
  const turn = (amount: 2 | 3) => last && replaceLast({ ...last, amount: last.amount === amount ? 1 : amount });
  return (
    <div className="own">
      <label htmlFor="own-moves" className="h2">{t('cube.ownLabel')}</label>
      <p className="muted small">{t('cube.ownHelp')}</p>
      {puzzle === 'skewb' && <SkewbLetters />}
      <textarea id="own-moves" rows={3} value={text} onChange={(e) => onChange(e.target.value)} autoCapitalize="off" autoComplete="off" spellCheck={false} translate="no" />
      <div className={`keypad keypad-${puzzle}`} role="group" aria-label={t('cube.keypad')} translate="no">
        {KEYS[puzzle].map((k) => (
          <button key={k} type="button" className="button" disabled={!moves} onClick={() => moves && onChange(formatAlg([...moves, { family: k, amount: 1 }]))}>{k}</button>
        ))}
        <button type="button" className="button" disabled={!last} onClick={() => turn(3)}>&prime;</button>
        <button type="button" className="button" disabled={!last || (puzzle === 'skewb' && !'xyz'.includes(last.family))} onClick={() => turn(2)}>2</button>
        <button type="button" className="button" disabled={!last} onClick={() => replaceLast()} aria-label={t('cube.erase')} title={t('cube.erase')}><Delete size={18} aria-hidden="true" /></button>
      </div>
      <div role="status">
        {!valid ? <p className="bad">{t('cube.ownBad')}</p>
          : !last ? <p className="muted">{t('cube.ownEmpty')}</p>
          : solved ? <p className="good">{t('cube.ownSolved')}</p> : <p>{t('cube.ownUnsolved')}</p>}
        {solve && last && <p className="muted small">{t('cube.saved', { time: formatTime(finalTime(solve)) })}</p>}
      </div>
    </div>
  );
}

function Steps({ steps, at, ms, onPick }: { steps: Shown[]; at: number; ms?: number; onPick: (move: number) => void }) {
  const { t, i18n } = useTranslation();
  const name = useCaseName();
  if (!steps.length) return null;
  const total = turnsIn(movesOf(steps));
  let index = 0;
  return (
    <>
      <ol className="solution">
        {steps.map((s, i) => {
          const c = getCase(s.caseId);
          const first = index;
          index += s.moves.length;
          return (
            <li key={i} className={at >= first && at < index ? 'is-current' : ''}>
              <div className="step-head">
                <strong>{t(`cube.steps.${s.kind}`)}</strong>
                {s.colours?.map((f) => <span key={f} className="chip" role="img" aria-label={t(`cube.colours.${WHITE_TOP[f]}`)} style={{ background: `var(--sticker-${WHITE_TOP[f]})` }} />)}
                {c && s.setId && <Link to={`/algs/${s.setId}/${c.id}`} className="small">{name(c)}</Link>}
                <span className="muted small">{t('cube.turns', { count: turnsIn(s.moves) })}</span>
              </div>
              <div className="step-moves" translate="no">
                {s.moves.map((m, k) => (
                  <button key={k} type="button" aria-label={t('cube.goTo', { move: formatMove(m) })} aria-current={at === first + k || undefined} onClick={() => onPick(first + k)}>{formatMove(m)}</button>
                ))}
              </div>
            </li>
          );
        })}
      </ol>
      <p className="muted">
        {t('cube.total', { count: total })}
        {ms ? ` · ${t('cube.speed', { tps: new Intl.NumberFormat(i18n.language, { maximumFractionDigits: 1 }).format((total * 1000) / ms) })}` : ''}
      </p>
    </>
  );
}
