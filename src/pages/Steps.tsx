import { ArrowRight, Minus, Plus, Trash2 } from 'lucide-react';
import { useEffect, useEffectEvent, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ColourField, letGo, Solution, StepPage, StepScramble, TimeTiles, Tiles, useDrills, useStepScramble } from '../components/StepParts.tsx';
import { Digits, TimerPad } from '../components/TimerPad.tsx';
import { Segmented } from '../components/ui.tsx';
import { medianOf } from '../lib/coach.ts';
import { db, newId, type Drill } from '../lib/db.ts';
import { startMetronome } from '../lib/metronome.ts';
import { useSettings } from '../lib/settings.ts';
import {
  bestTempo, clampTempo, CROSS_LEVELS, F2L_LEVELS, levelUp, nextTempo, PAUSES, TEMPO, type CrossLevel, type F2lLevel, type Pauses,
} from '../lib/steps.ts';
import { formatTime } from '../lib/time.ts';

export function CrossPage() {
  const { t } = useTranslation();
  const { crossLevel, crossColour, set } = useSettings();
  return (
    <StepPage title={t('steps.cross.title')} text={t('steps.cross.text')}>
      <div className="filters hide-solving">
        <div className="field step-field">
          <span>{t('steps.cross.level')}</span>
          <Segmented<CrossLevel> label={t('steps.cross.level')} value={crossLevel} onChange={(l) => set({ crossLevel: l })}
            options={CROSS_LEVELS.map((l) => ({ value: l, label: l === 'any' ? t('steps.any') : l }))} />
        </div>
        <ColourField />
      </div>
      <TimedStep key={`${crossLevel}-${crossColour}`} step="cross" level={crossLevel} />
    </StepPage>
  );
}

export function F2lPage() {
  const { t } = useTranslation();
  const { f2lLevel, f2lSplits, crossColour, set } = useSettings();
  return (
    <StepPage title={t('steps.f2l.title')} text={t('steps.f2l.text')}>
      <div className="filters hide-solving">
        <div className="field step-field">
          <span>{t('steps.f2l.level')}</span>
          <Segmented<F2lLevel> label={t('steps.f2l.level')} value={f2lLevel} onChange={(l) => set({ f2lLevel: l })}
            options={F2L_LEVELS.map((l) => ({ value: l, label: l }))} />
        </div>
        <ColourField />
      </div>
      {f2lLevel !== '1' && (
        <label className="check hide-solving">
          <input type="checkbox" role="switch" checked={f2lSplits} onChange={(e) => {
            set({ f2lSplits: e.target.checked });
            letGo(e.target);
          }} />
          <span>{t('steps.f2l.splits')}{f2lSplits && <span className="muted small"><br />{t('steps.f2l.splitsText')}</span>}</span>
        </label>
      )}
      <TimedStep key={`${f2lLevel}-${crossColour}`} step="f2l" level={f2lLevel} laps={f2lSplits ? Number(f2lLevel) : 1} />
    </StepPage>
  );
}

function TimedStep({ step, level, laps = 1 }: { step: 'cross' | 'f2l'; level: CrossLevel | F2lLevel; laps?: number }) {
  const { t } = useTranslation();
  const { crossColour: colour, inspection, set } = useSettings();
  const { scramble, failed, renew } = useStepScramble({ step, colour, level } as Parameters<typeof useStepScramble>[0]);
  const drills = useDrills(step)?.filter((d) => d.level === level);
  const [result, setResult] = useState<Drill | null>(null);
  const [peeked, setPeeked] = useState(false);

  const stop = (ms: number, laps: number[]) => {
    const drill: Drill = {
      id: newId(), step, level, at: Date.now(), ms, scramble: scramble!, ...(laps.length > 1 && { splits: laps }),
    };
    setResult(drill);
    if (!peeked) void db.drills.add(drill);
  };
  const top = useRef<HTMLDivElement>(null);
  const next = () => {
    top.current?.scrollIntoView();
    setResult(null);
    setPeeked(false);
    renew();
  };
  const remove = () => {
    void db.drills.delete(result!.id);
    next();
  };

  const times = drills?.map((d) => d.ms) ?? [];
  const higher = result && levelUp(step, level, times);
  const slowest = result?.splits ? result.splits.indexOf(Math.max(...result.splits)) : -1;
  return (
    <div className="step" ref={top}>
      <StepScramble scramble={scramble} failed={failed} colour={colour} onRetry={renew} />
      {result ? (
        <>
          <div className="center"><Digits text={formatTime(result.ms)} /></div>
          {result.splits && (
            <>
              <ol className="splits">
                {result.splits.map((ms, i) => (
                  <li key={i} className={i === slowest ? 'slowest' : undefined}>
                    <span className="muted small">{t('steps.f2l.pair', { n: i + 1 })}</span>
                    <strong>{formatTime(ms)}</strong>
                  </li>
                ))}
              </ol>
              {slowest > 0 && <p>{t('steps.f2l.slowest', { n: slowest + 1 })}</p>}
            </>
          )}
          <div className="row">
            <button type="button" className="button primary large" autoFocus onClick={next}>{t('steps.next')} <ArrowRight size={20} aria-hidden="true" /></button>
            {!peeked && <button type="button" className="icon-button" aria-label={t('steps.delete')} title={t('steps.delete')} onClick={remove}><Trash2 size={18} /></button>}
          </div>
          {higher && (
            <div className="panel empty">
              <p>{t('steps.levelUp', { time: formatTime(medianOf(times.slice(-5)), 1) })}</p>
              <button type="button" className="button" onClick={() => set(step === 'cross' ? { crossLevel: higher as CrossLevel } : { f2lLevel: higher as F2lLevel })}>
                {t('steps.levelUpButton')}
              </button>
            </div>
          )}
        </>
      ) : (
        <TimerPad enabled={Boolean(scramble)} inspection={inspection} shown={formatTime(0)} laps={laps} onStop={(ms, _, laps) => stop(ms, laps)}
          runningHint={(lap) => (laps > 1 ? t('steps.f2l.now', { n: lap + 1, total: laps }) : t(`steps.${step}.stop`))} />
      )}
      {scramble && <Solution key={scramble} step={step} scramble={scramble} colour={colour} onOpen={() => !result && setPeeked(true)} />}
      {peeked && <p className="muted small hide-solving">{t('steps.peeked')}</p>}
      {drills && <TimeTiles drills={drills} />}
    </div>
  );
}

const COUNT_IN = 4;

export function LookaheadPage() {
  const { t } = useTranslation();
  const { crossColour } = useSettings();
  return (
    <StepPage title={t('steps.lookahead.title')} text={t('steps.lookahead.text')}>
      <Lookahead key={crossColour} />
    </StepPage>
  );
}

function Lookahead() {
  const { t } = useTranslation();
  const { crossColour: colour, tempo, set } = useSettings();
  const { scramble, failed, renew } = useStepScramble({ step: 'f2l', colour, level: '4' });
  const drills = useDrills('lookahead');
  /** Number of the last beat heard, or null when the metronome is off. */
  const [beat, setBeat] = useState<number | null>(null);
  const [ms, setMs] = useState<number | null>(null);
  const [verdict, setVerdict] = useState<Pauses | null>(null);
  const stopSound = useRef<(() => void) | null>(null);
  const startedAt = useRef<number | null>(null);
  const running = beat !== null;

  const start = () => {
    startedAt.current = null;
    setVerdict(null);
    setBeat(-1);
    stopSound.current = startMetronome(tempo, COUNT_IN, (n, at) => {
      if (n === COUNT_IN) startedAt.current = at;
      setBeat(n);
    });
  };
  const stop = (at: number) => {
    stopSound.current?.();
    stopSound.current = null;
    setBeat(null);
    // Stopping during the four first beats cancels.
    if (startedAt.current !== null && at > startedAt.current) setMs(at - startedAt.current);
  };
  const top = useRef<HTMLDivElement>(null);
  const answer = (pauses: Pauses) => {
    top.current?.scrollIntoView();
    void db.drills.add({ id: newId(), step: 'lookahead', level: '4', at: Date.now(), ms: ms!, scramble: scramble!, bpm: tempo, pauses });
    set({ tempo: nextTempo(tempo, pauses) });
    setVerdict(pauses);
    setMs(null);
    renew();
  };

  useEffect(() => () => stopSound.current?.(), []);
  useEffect(() => {
    document.body.classList.toggle('solving', running);
    return () => document.body.classList.remove('solving');
  }, [running]);

  const stopNow = useEffectEvent((at: number) => stop(at));
  useEffect(() => {
    if (!running) return;
    const swallow = (e: Event) => {
      e.preventDefault();
      e.stopPropagation();
    };
    const key = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey || e.repeat) return;
      e.preventDefault();
      // Releasing the key must not press the button that shows up.
      window.addEventListener('keyup', swallow, { capture: true, once: true });
      stopNow(e.timeStamp);
    };
    const press = (e: PointerEvent) => {
      swallow(e);
      window.addEventListener('click', swallow, { capture: true, once: true });
      window.addEventListener('pointerup', () => setTimeout(() => window.removeEventListener('click', swallow, true), 50), { capture: true, once: true });
      stopNow(e.timeStamp);
    };
    const hidden = () => document.hidden && stopNow(-1);
    window.addEventListener('keydown', key);
    window.addEventListener('pointerdown', press, true);
    document.addEventListener('visibilitychange', hidden);
    return () => {
      window.removeEventListener('keydown', key);
      window.removeEventListener('pointerdown', press, true);
      document.removeEventListener('visibilitychange', hidden);
    };
  }, [running]);

  const counting = running && beat < COUNT_IN;
  const best = bestTempo(drills ?? []);
  return (
    <div className="step" ref={top}>
      <div className="filters hide-solving"><ColourField /></div>
      <div className="field hide-solving">
        <span id="tempo">{t('steps.lookahead.tempo')}, {t('steps.lookahead.perMinute')}</span>
        <div className="tempo">
          <button type="button" className="icon-button" aria-label={t('steps.lookahead.slower')} disabled={ms !== null || tempo <= TEMPO.min} onClick={() => set({ tempo: clampTempo(tempo - TEMPO.step) })}><Minus size={20} /></button>
          <output>{tempo}</output>
          <button type="button" className="icon-button" aria-label={t('steps.lookahead.faster')} disabled={ms !== null || tempo >= TEMPO.max} onClick={() => set({ tempo: clampTempo(tempo + TEMPO.step) })}><Plus size={20} /></button>
          <input type="range" aria-labelledby="tempo" {...TEMPO} value={tempo} disabled={ms !== null} onChange={(e) => set({ tempo: clampTempo(Number(e.target.value)) })} />
        </div>
      </div>
      <StepScramble scramble={scramble} failed={failed} colour={colour} onRetry={renew} />

      {ms !== null ? (
        <div className="panel solution">
          <p className="answer-time">{formatTime(ms)} <span className="muted small">{t('steps.lookahead.beats', { count: Math.floor(ms / (60_000 / tempo)) + 1 })}</span></p>
          <h2>{t('steps.lookahead.ask')}</h2>
          <div className="row">
            {PAUSES.map((p) => <button key={p} type="button" className="button" onClick={() => answer(p)}>{t(`steps.lookahead.pauses.${p}`)}</button>)}
          </div>
        </div>
      ) : running ? (
        <div className="pad">
          <div className="beat" aria-hidden="true">
            {[0, 1, 2, 3].map((i) => <span key={i} className={beat >= 0 && beat % 4 === i ? 'on' : undefined} />)}
          </div>
          <p className="h2 center">{counting ? t('steps.lookahead.ready') : t('steps.lookahead.stop')}</p>
        </div>
      ) : (
        <>
          {verdict && <p role="status">{t(`steps.lookahead.result.${verdict}`, { bpm: tempo })}</p>}
          <div className="row">
            <button type="button" className="button primary large" disabled={!scramble} onClick={start}>{t('steps.lookahead.start')}</button>
            <span className="muted small">{t('steps.lookahead.startHint')}</span>
          </div>
        </>
      )}
      {scramble && !running && <Solution key={scramble} step="f2l" scramble={scramble} colour={colour} />}
      {drills && drills.length > 0 && (
        <Tiles items={[
          { label: t('steps.lookahead.bestTempo'), value: best === null ? '–' : String(best) },
          { label: t('steps.count'), value: String(drills.length) },
        ]} />
      )}
    </div>
  );
}
