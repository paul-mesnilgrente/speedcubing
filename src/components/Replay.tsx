import type { TwistyPlayer } from 'cubing/twisty';
import { useEffect, useImperativeHandle, useRef, useState, type Ref } from 'react';
import { useTranslation } from 'react-i18next';
import type { Puzzle } from '../algs/catalog.ts';

export interface ReplayHandle {
  /** Shows the cube just after this move, or before the first one with -1. */
  goTo: (move: number) => void;
}

/** 3D cube that plays moves from any position, and tells which move it is at. */
export default function Replay({ setup, alg, puzzle, atEnd, onMove, ref }: {
  setup: string;
  alg: string;
  puzzle: Puzzle;
  /** Whether to show the end when the moves change, instead of the start. */
  atEnd: boolean;
  onMove: (move: number) => void;
  ref?: Ref<ReplayHandle>;
}) {
  const { t } = useTranslation();
  const box = useRef<HTMLDivElement>(null);
  const [player, setPlayer] = useState<TwistyPlayer | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let stop = false;
    let created: TwistyPlayer | undefined;
    import('cubing/twisty')
      .then(({ TwistyPlayer }) => {
        if (stop || !box.current) return;
        created = new TwistyPlayer({
          puzzle: puzzle === '222' ? '2x2x2' : '3x3x3',
          background: 'none', hintFacelets: 'none', controlPanel: 'bottom-row', viewerLink: 'none',
          tempoScale: 1.5, cameraLatitude: 32, cameraLongitude: 28,
        });
        box.current.append(created);
        setPlayer(created);
      })
      .catch(() => setFailed(true));
    return () => {
      stop = true;
      created?.remove();
      setPlayer(null);
    };
  }, [puzzle]);

  useEffect(() => {
    if (!player) return;
    player.pause();
    player.experimentalSetupAlg = setup;
    player.alg = alg;
    if (atEnd) player.jumpToEnd();
    else player.jumpToStart();
  }, [player, setup, alg, atEnd]);

  useEffect(() => {
    if (!player) return;
    const model = player.experimentalModel;
    const listen = async ({ timestamp }: { timestamp: number }) => {
      const indexer = await model.indexer.get();
      // Just before the current time, so that a move stays marked once it is done.
      onMove(timestamp > 0 ? Number(indexer.timestampToIndex((timestamp - 1) as never)) : -1);
    };
    model.detailedTimelineInfo.addFreshListener(listen);
    return () => model.detailedTimelineInfo.removeFreshListener(listen);
  }, [player, onMove]);

  useImperativeHandle(ref, () => ({
    goTo: (move) => {
      if (!player) return;
      player.pause();
      void player.experimentalModel.indexer.get().then((indexer) => {
        const last = Number(indexer.numAnimatedLeaves()) - 1;
        if (move >= last) player.jumpToEnd();
        else player.timestamp = indexer.indexToMoveStartTimestamp((move + 1) as never);
      });
    },
  }), [player]);

  return (
    <div className="player" ref={box}>
      {failed && <p className="muted">{t('alg.playerFailed')}</p>}
    </div>
  );
}
