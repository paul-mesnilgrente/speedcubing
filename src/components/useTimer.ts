import { useCallback, useEffect, useEffectEvent, useRef, useState } from 'react';
import { inspectionPenalty, type Penalty } from '../lib/time.ts';

export type Phase = 'idle' | 'holding' | 'ready' | 'inspecting' | 'running';

interface Options {
  enabled: boolean;
  inspection: boolean;
  holdMs: number;
  /** Number of presses it takes to stop. The ones before the last only mark the time. */
  laps?: number;
  /** Gets the total, and the time of each lap. */
  onStop: (ms: number, penalty: Penalty, laps: number[]) => void;
  /** Called at 8 and 12 seconds of inspection. */
  onWarning?: (seconds: number) => void;
}

const isTyping = (target: EventTarget | null) =>
  target instanceof HTMLElement && (target.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName));

/**
 * Timer driven by the space bar or by touch: hold, release to start, press anything to stop.
 * With inspection, a first press and release starts the 15 seconds.
 */
export function useTimer({ enabled, inspection, holdMs, laps = 1, onStop, onWarning }: Options) {
  const [phase, setPhaseState] = useState<Phase>('idle');
  const [elapsed, setElapsed] = useState(0);
  const phaseRef = useRef<Phase>('idle');
  const startedAt = useRef(0);
  const inspectedFrom = useRef<number | null>(null);
  const marks = useRef<number[]>([]);
  const [lap, setLap] = useState(0);
  const warned = useRef(0);
  const penalty = useRef<Penalty>('ok');
  const holdTimer = useRef<ReturnType<typeof setTimeout>>(undefined);
  /** The press that stopped the timer must be released before a new one counts. */
  const released = useRef(true);

  const setPhase = useCallback((p: Phase) => {
    phaseRef.current = p;
    setPhaseState(p);
  }, []);

  const cancel = useCallback(() => {
    clearTimeout(holdTimer.current);
    inspectedFrom.current = null;
    setPhase('idle');
  }, [setPhase]);

  const press = useEffectEvent((at: number) => {
    if (phaseRef.current === 'running') {
      released.current = false;
      const ms = Math.max(0, at - startedAt.current);
      marks.current.push(ms);
      setLap(marks.current.length);
      if (marks.current.length < laps) return;
      setElapsed(ms);
      setPhase('idle');
      onStop(ms, penalty.current, marks.current.map((m, i, all) => m - (all[i - 1] ?? 0)));
      return;
    }
    if (!released.current || !enabled || phaseRef.current === 'holding' || phaseRef.current === 'ready') return;
    if (inspection && inspectedFrom.current === null) {
      setPhase('ready');
      return;
    }
    setPhase('holding');
    clearTimeout(holdTimer.current);
    holdTimer.current = setTimeout(() => setPhase('ready'), holdMs);
  });

  const release = useEffectEvent((at: number) => {
    released.current = true;
    clearTimeout(holdTimer.current);
    if (phaseRef.current === 'holding') {
      setPhase(inspectedFrom.current === null ? 'idle' : 'inspecting');
    } else if (phaseRef.current === 'ready') {
      if (inspection && inspectedFrom.current === null) {
        inspectedFrom.current = at;
        warned.current = 0;
        setElapsed(0);
        setPhase('inspecting');
        return;
      }
      penalty.current = inspectedFrom.current === null ? 'ok' : inspectionPenalty(at - inspectedFrom.current);
      inspectedFrom.current = null;
      startedAt.current = at;
      marks.current = [];
      setLap(0);
      setElapsed(0);
      setPhase('running');
    }
  });

  const warn = useEffectEvent((s: number) => onWarning?.(s));

  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      const running = phaseRef.current === 'running';
      if (e.key === 'Escape' && !running) return cancel();
      if (running ? e.metaKey || e.ctrlKey || e.altKey : e.code !== 'Space' || isTyping(e.target)) return;
      if (!running && !enabled) return;
      // Also stops the space bar from scrolling or clicking the focused button.
      e.preventDefault();
      if (!e.repeat) press(e.timeStamp);
    };
    const up = (e: KeyboardEvent) => {
      if (e.code === 'Space' && !isTyping(e.target) && (enabled || !released.current)) e.preventDefault();
      if (e.code === 'Space' || !released.current) release(e.timeStamp);
    };
    window.addEventListener('keydown', down);
    window.addEventListener('keyup', up);
    window.addEventListener('blur', cancelHold);
    function cancelHold() {
      released.current = true;
      if (phaseRef.current === 'holding' || phaseRef.current === 'ready') {
        clearTimeout(holdTimer.current);
        setPhase(inspectedFrom.current === null ? 'idle' : 'inspecting');
      }
    }
    return () => {
      window.removeEventListener('keydown', down);
      window.removeEventListener('keyup', up);
      window.removeEventListener('blur', cancelHold);
    };
  }, [cancel, enabled, setPhase]);

  // While running, a touch anywhere stops the timer.
  useEffect(() => {
    if (phase !== 'running') return;
    const swallow = (e: Event) => {
      e.preventDefault();
      e.stopPropagation();
    };
    const stop = (e: PointerEvent) => {
      swallow(e);
      // The same touch then sends a click, which must not press the button that shows up under it.
      window.addEventListener('click', swallow, { capture: true, once: true });
      const free = () => {
        released.current = true;
        setTimeout(() => window.removeEventListener('click', swallow, true), 50);
        window.removeEventListener('pointerup', free, true);
        window.removeEventListener('pointercancel', free, true);
      };
      window.addEventListener('pointerup', free, true);
      window.addEventListener('pointercancel', free, true);
      press(e.timeStamp);
    };
    window.addEventListener('pointerdown', stop, true);
    return () => window.removeEventListener('pointerdown', stop, true);
  }, [phase]);

  const live = phase === 'running' || inspectedFrom.current !== null;
  useEffect(() => {
    if (!live) return;
    let frame = 0;
    const tick = () => {
      const from = phaseRef.current === 'running' ? startedAt.current : inspectedFrom.current;
      if (from !== null) {
        const ms = Math.max(0, performance.now() - from);
        setElapsed(ms);
        if (phaseRef.current !== 'running') {
          for (const s of [8, 12]) {
            if (ms >= s * 1000 && warned.current < s) {
              warned.current = s;
              warn(s);
            }
          }
        }
      }
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [live]);

  useEffect(() => () => clearTimeout(holdTimer.current), []);

  const pad = {
    onPointerDown: (e: React.PointerEvent) => {
      if (e.button !== 0 || phaseRef.current === 'running') return;
      e.currentTarget.setPointerCapture(e.pointerId);
      press(e.timeStamp);
    },
    onPointerUp: (e: React.PointerEvent) => release(e.timeStamp),
    onPointerCancel: cancel,
    onContextMenu: (e: React.MouseEvent) => e.preventDefault(),
  };
  return { phase, elapsed, lap, inspecting: live && phase !== 'running', pad };
}
