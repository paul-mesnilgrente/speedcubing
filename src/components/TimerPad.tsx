import { useEffect, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { useSettings } from '../lib/settings.ts';
import { formatTime, inspectionPenalty, type Penalty } from '../lib/time.ts';
import { useTimer } from './useTimer.ts';

/** Digits of equal width, so that the time does not shake while it runs. */
export function Digits({ text }: { text: string }) {
  return (
    <span className="digits">
      <span className="sr-only">{text}</span>
      <span aria-hidden="true">
        {[...text].map((ch, i) => (/\d/.test(ch) ? <span key={i} className="digit">{ch}</span> : ch))}
      </span>
    </span>
  );
}

function useBeep() {
  const audio = useRef<AudioContext>(undefined);
  useEffect(() => () => void audio.current?.close(), []);
  return (times: number) => {
    audio.current ??= new AudioContext();
    const ctx = audio.current;
    for (let i = 0; i < times; i++) {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.frequency.value = 880;
      gain.gain.value = 0.15;
      osc.connect(gain).connect(ctx.destination);
      osc.start(ctx.currentTime + i * 0.18);
      osc.stop(ctx.currentTime + i * 0.18 + 0.1);
    }
  };
}

interface Props {
  enabled?: boolean;
  inspection?: boolean;
  /** Time to show while waiting. */
  shown: string;
  /** Presses it takes to stop, to time several parts. */
  laps?: number;
  /** What to do now, while the timer runs. */
  runningHint?: (lap: number) => string;
  onStop: (ms: number, penalty: Penalty, laps: number[]) => void;
}

export function TimerPad({ enabled = true, inspection = false, shown, laps, runningHint, onStop }: Props) {
  const { t } = useTranslation();
  const { holdMs, hideTime, inspectionSound } = useSettings();
  const beep = useBeep();
  const { phase, elapsed, lap, inspecting, pad } = useTimer({
    enabled, inspection, holdMs, laps, onStop,
    onWarning: (s) => {
      if (!inspectionSound) return;
      beep(s === 8 ? 1 : 2);
      navigator.vibrate?.(s === 8 ? 100 : [100, 80, 100]);
    },
  });

  const focused = phase === 'running' || inspecting;
  useEffect(() => {
    document.body.classList.toggle('solving', focused);
    return () => document.body.classList.remove('solving');
  }, [focused]);

  let text = shown;
  if (phase === 'running') text = hideTime ? t('timer.solving') : formatTime(elapsed, 1);
  else if (inspecting) {
    const p = inspectionPenalty(elapsed);
    text = p === 'ok' ? String(Math.ceil((15_000 - elapsed) / 1000)) : p === '+2' ? '+2' : 'DNF';
  } else if (phase !== 'idle') text = formatTime(0);

  const late = inspecting && phase === 'inspecting' && elapsed >= 8000;
  return (
    <div className={`pad pad-${phase}${late ? ' pad-late' : ''}`} {...pad}>
      <Digits text={text} />
      <div className="pad-hint">
        {phase === 'idle' && enabled && (
          <>
            <span className="only-mouse">{t(inspection ? 'timer.hintInspectKey' : 'timer.hintKey')}</span>
            <span className="only-touch">{t(inspection ? 'timer.hintInspectTouch' : 'timer.hintTouch')}</span>
          </>
        )}
        {phase === 'inspecting' && t('timer.inspecting')}
        {phase === 'running' && runningHint?.(lap)}
      </div>
    </div>
  );
}
