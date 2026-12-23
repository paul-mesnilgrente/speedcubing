import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { Eye, Play } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { getSet } from '../algs/catalog.ts';
import { crossLength, solveCross } from '../cube/cross.ts';
import { solvePairs } from '../cube/f2l.ts';
import { COLOUR_NAMES, COLOURS, frontColour, heldAfter, type Colour } from '../cube/hold.ts';
import { drillsOf, type Drill } from '../lib/db.ts';
import { useSettings } from '../lib/settings.ts';
import { averageOf } from '../lib/stats.ts';
import { nextStepScramble, type StepRequest } from '../lib/steps.ts';
import { formatTime } from '../lib/time.ts';
import { algFor, useChoices } from '../lib/useData.ts';
import { TrainTabs } from './TrainTabs.tsx';
import { SolveAlg } from './SolveAlg.tsx';
import { Alg } from './ui.tsx';

const Player = lazy(() => import('./Player.tsx'));

/** Frame of the step training pages. There is no cross or F2L on a 2x2. */
export function StepPage({ title, text, children }: { title: string; text: string; children: ReactNode }) {
  const { t } = useTranslation();
  const { puzzle, set } = useSettings();
  return (
    <div className="page narrow">
      <TrainTabs />
      <h1 className="hide-solving">{title}</h1>
      {puzzle === '333' ? (
        <>
          <p className="lead hide-solving">{text}</p>
          {children}
        </>
      ) : (
        <div className="panel empty">
          <p>{t('steps.only3x3')}</p>
          <button type="button" className="button primary" onClick={() => set({ puzzle: '333' })}>{t('steps.switch')}</button>
        </div>
      )}
    </div>
  );
}

export function ColourField() {
  const { t } = useTranslation();
  const { crossColour, set } = useSettings();
  return (
    <label className="field">
      <span>{t('steps.colour')}</span>
      <select value={crossColour} onChange={(e) => {
        set({ crossColour: e.target.value as Colour });
        letGo(e.target);
      }}>
        {COLOUR_NAMES.map((c) => <option key={c} value={c}>{t(`steps.colours.${c}`)}</option>)}
      </select>
    </label>
  );
}

/** Leaves a field changed with the mouse, so that the space bar starts the timer instead of the field. */
export const letGo = (field: HTMLElement) => {
  if (!field.matches(':focus-visible')) field.blur();
};

/** The scramble to do now, and a way to ask for another. */
export function useStepScramble({ step, colour, level }: StepRequest) {
  const [scramble, setScramble] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);
  const request = useRef(0);
  const renew = useCallback(() => {
    const id = ++request.current;
    setScramble(null);
    setFailed(false);
    nextStepScramble({ step, colour, level } as StepRequest).then(
      (s) => request.current === id && setScramble(s),
      () => request.current === id && setFailed(true),
    );
  }, [step, colour, level]);
  useEffect(() => {
    renew();
    return () => void request.current++;
  }, [renew]);
  return { scramble, failed, renew };
}

export function StepScramble({ scramble, failed, colour, onRetry }: {
  scramble: string | null; failed: boolean; colour: Colour; onRetry: () => void;
}) {
  const { t, i18n } = useTranslation();
  const name = (c: Colour) => t(`steps.colours.${c}`).toLocaleLowerCase(i18n.language);
  return (
    <div className="scramble">
      {failed ? (
        <button type="button" className="button" onClick={onRetry}>{t('timer.newScramble')}</button>
      ) : scramble ? (
        <>
          <Alg text={scramble} big />
          <p className="muted small hide-solving">{t('steps.hold', { bottom: name(colour), front: name(frontColour(colour)) })}</p>
        </>
      ) : (
        <p className="muted">{t('timer.scrambling')}</p>
      )}
    </div>
  );
}

function Watch({ scramble, colour, alg }: { scramble: string; colour: Colour; alg: string }) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  if (!open) {
    return <button type="button" className="button" onClick={() => setOpen(true)}><Play size={18} aria-hidden="true" /> {t('steps.watch')}</button>;
  }
  return (
    <Suspense fallback={<div className="player" />}>
      <Player alg={alg} puzzle="333" scramble={`${scramble} ${COLOURS[colour]!.rotation}`} />
    </Suspense>
  );
}

function CrossSolution({ scramble, colour }: { scramble: string; colour: Colour }) {
  const { t } = useTranslation();
  const { length, solutions } = useMemo(() => {
    const held = heldAfter(scramble, colour);
    return { length: crossLength(held), solutions: solveCross(held) };
  }, [scramble, colour]);
  const [first, ...others] = solutions;
  return (
    <div className="panel solution">
      <h2>{t('steps.cross.solution', { count: length })}</h2>
      <Alg text={first!} big />
      {others.length > 0 && (
        <div>
          <p className="muted small">{t('steps.cross.others')}</p>
          {others.map((s) => <p key={s}><Alg text={s} /></p>)}
        </div>
      )}
      {length > 0 && <Watch scramble={scramble} colour={colour} alg={first!} />}
    </div>
  );
}

function F2lSolution({ scramble, colour }: { scramble: string; colour: Colour }) {
  const { t } = useTranslation();
  const choices = useChoices();
  const steps = useMemo(
    () => choices && solvePairs(heldAfter(scramble, colour), getSet('f2l')!.cases.map((c) => algFor(c, choices))),
    [scramble, colour, choices],
  );
  if (!steps) return null;
  let pair = 0;
  return (
    <div className="panel solution">
      <h2>{t('steps.f2l.solution')}</h2>
      <p className="muted small">{t('steps.f2l.solutionText')}</p>
      <ol>
        {steps.map((s, i) => (
          <li key={i}>
            <span className="muted small">{s.pair ? t('steps.f2l.pair', { n: ++pair }) : t('steps.f2l.rescue')}</span>
            {s.pair ? <SolveAlg text={s.alg} puzzle="333" pair explain /> : <Alg text={s.alg} />}
          </li>
        ))}
      </ol>
      <Watch scramble={scramble} colour={colour} alg={steps.map((s) => s.alg).join(' ')} />
    </div>
  );
}

/** The solution, hidden until asked for. */
export function Solution({ step, scramble, colour, onOpen }: {
  step: 'cross' | 'f2l'; scramble: string; colour: Colour; onOpen?: () => void;
}) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  if (open) return step === 'cross' ? <CrossSolution scramble={scramble} colour={colour} /> : <F2lSolution scramble={scramble} colour={colour} />;
  const show = () => {
    setOpen(true);
    onOpen?.();
  };
  return <div className="row hide-solving"><button type="button" className="button" onClick={show}><Eye size={18} aria-hidden="true" /> {t('steps.show')}</button></div>;
}

export const useDrills = (step: Drill['step']) => useLiveQuery(() => drillsOf(step), [step]);

export function Tiles({ items }: { items: { label: string; value: string }[] }) {
  return (
    <dl className="tiles hide-solving">
      {items.map(({ label, value }) => <div key={label} className="panel tile"><dt>{label}</dt><dd>{value}</dd></div>)}
    </dl>
  );
}

export function TimeTiles({ drills }: { drills: Drill[] }) {
  const { t } = useTranslation();
  if (!drills.length) return null;
  const times = drills.map((d) => d.ms);
  return (
    <Tiles items={[
      { label: t('steps.last5'), value: formatTime(averageOf(times, 5)) },
      { label: t('steps.best'), value: formatTime(times.reduce((a, b) => Math.min(a, b))) },
      { label: t('steps.count'), value: String(times.length) },
    ]} />
  );
}
