import type { TwistyPlayer } from 'cubing/twisty';
import { useEffect, useImperativeHandle, useRef, useState, type Ref } from 'react';
import { useTranslation } from 'react-i18next';
import type { Puzzle } from '../algs/catalog.ts';
import { formatMove, invert } from '../cube/engine.ts';
import { kitOf } from '../cube/kit.ts';
import { createPlayer, viewOf } from '../lib/twisty.ts';

export interface MoveCubeHandle {
  /** Does one more move, after those already waiting. */
  play: (move: string) => void;
  /** Undoes everything, quickly, back to the solved cube. */
  reset: () => void;
}

interface State {
  player: TwistyPlayer | null;
  waiting: ({ move: string; undo: boolean } | 'reset')[];
  /** Moves done since the cube was last solved. */
  done: string[];
  running: boolean;
}

const frame = () => new Promise<number>((done) => requestAnimationFrame(done));
/** A move takes half a second divided by this. Slow enough to follow on a real cube. */
const TEMPO = 0.8;
const RESET_MS = 1200;

/** Turns the view back to the front, unless it is already there. */
async function faceFront(player: TwistyPlayer, view: ReturnType<typeof viewOf>, stopped: () => boolean): Promise<void> {
  const { latitude, longitude } = await player.experimentalModel.twistySceneModel.orbitCoordinates.get();
  const up = view.latitude - latitude;
  // The short way round.
  const round = ((view.longitude - longitude + 540) % 360) - 180;
  const far = Math.max(Math.abs(up), Math.abs(round));
  if (far < 0.5) return;
  const ms = 200 + 2 * far;
  const start = performance.now();
  for (let done = 0; done < 1 && !stopped(); ) {
    done = Math.min(1, Math.max(0, (await frame()) - start) / ms);
    const eased = done * done * (3 - 2 * done);
    player.cameraLatitude = latitude + up * eased;
    player.cameraLongitude = longitude + round * eased;
  }
}

/** 3D cube that does moves one after the other, each from where the last one left it. */
export default function MoveCube({ puzzle, onMove, onChange, ref }: {
  puzzle: Puzzle;
  /** The move being done, or null when the cube is at rest. */
  onMove: (move: string | null) => void;
  /** Whether the cube is away from solved, or on its way there. */
  onChange: (moved: boolean) => void;
  ref?: Ref<MoveCubeHandle>;
}) {
  const { t } = useTranslation();
  const box = useRef<HTMLDivElement>(null);
  const [failed, setFailed] = useState(false);
  const state = useRef<State>({ player: null, waiting: [], done: [], running: false });

  const kit = kitOf(puzzle);
  const left = (done: string[]) => kit.simplify(kit.parse(done.join(' '))!);
  const run = async () => {
    const s = state.current;
    const { player } = s;
    if (!player || s.running) return;
    s.running = true;
    const stopped = () => s.player !== player;
    let undoTempo = TEMPO;
    while (s.waiting.length) {
      const step = s.waiting.shift()!;
      if (step === 'reset') {
        const back = invert(left(s.done)).map((m) => ({ move: formatMove(m), undo: true }));
        s.waiting.unshift(...back);
        undoTempo = Math.max(2, (500 * back.length) / RESET_MS);
        continue;
      }
      await faceFront(player, viewOf(puzzle), stopped);
      if (stopped()) return;
      onMove(step.undo ? null : step.move);
      // Catches up when buttons are pressed faster than the cube turns.
      player.tempoScale = step.undo ? undoTempo : TEMPO * (s.waiting.length + 1);
      player.experimentalAddMove(kit.toPlayer(step.move));
      const { alg, catchUpMove } = player.experimentalModel;
      await alg.get();
      while ((await catchUpMove.get()).move !== null) {
        await frame();
        if (stopped()) return;
      }
      s.done.push(step.move);
    }
    if (!left(s.done).length) {
      s.done = [];
      player.alg = '';
    }
    s.running = false;
    onMove(null);
    onChange(s.done.length > 0);
  };

  useEffect(() => {
    const s = state.current;
    let stop = false;
    let created: TwistyPlayer | undefined;
    createPlayer(puzzle, { experimentalSetupAlg: 'z2', controlPanel: 'none' })
      .then((player) => {
        if (stop || !box.current) return;
        created = player;
        box.current.append(player);
        s.player = player;
        void run();
      })
      .catch(() => setFailed(true));
    return () => {
      stop = true;
      created?.remove();
      Object.assign(s, { player: null, waiting: [], done: [], running: false });
    };
  }, [puzzle]);

  useImperativeHandle(ref, () => ({
    play: (move) => {
      state.current.waiting.push({ move, undo: false });
      onChange(true);
      void run();
    },
    reset: () => {
      // The move under way finishes first, the ones waiting are dropped.
      state.current.waiting = ['reset'];
      void run();
    },
  }));

  return (
    <div className="player" ref={box}>
      {failed && <p className="muted">{t('alg.playerFailed')}</p>}
    </div>
  );
}
