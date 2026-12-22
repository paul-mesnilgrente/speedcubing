import type { TwistyPlayer, TwistyPlayerConfig } from 'cubing/twisty';
import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { setupFor, type Puzzle } from '../algs/catalog.ts';
import { createPlayer } from '../lib/twisty.ts';

/** Animated 3D cube that plays an algorithm, by default on the case it solves. */
export default function Player({ alg, puzzle, scramble, setup, mask, autoplay = false }: {
  alg: string;
  puzzle: Puzzle;
  /** Scramble done beforehand, white on top. Used instead of `setup`. */
  scramble?: string;
  /** Moves done beforehand on a solved cube, last layer on top. By default, what `alg` solves. */
  setup?: string;
  /** Which stickers to show, for each kind of piece. */
  mask?: TwistyPlayerConfig['experimentalStickeringMaskOrbits'];
  autoplay?: boolean;
}) {
  const { t } = useTranslation();
  const box = useRef<HTMLDivElement>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let stop = false;
    let player: TwistyPlayer | undefined;
    createPlayer(puzzle, {
      // z2 puts yellow on top, like the pictures.
      experimentalSetupAlg: scramble ?? `z2 ${setup ?? setupFor(alg)}`,
      alg,
      ...(mask && { experimentalStickeringMaskOrbits: mask }),
    })
      .then((created) => {
        if (stop || !box.current) return;
        player = created;
        box.current.append(player);
        if (autoplay) player.play();
      })
      .catch(() => setFailed(true));
    return () => {
      stop = true;
      player?.remove();
    };
  }, [alg, puzzle, scramble, setup, mask, autoplay]);

  return (
    <div className="player" ref={box}>
      {failed && <p className="muted">{t('alg.playerFailed')}</p>}
    </div>
  );
}
