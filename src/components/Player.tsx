import type { TwistyPlayer, TwistyPlayerConfig } from 'cubing/twisty';
import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { setupFor, type Puzzle } from '../algs/catalog.ts';
import { kitOf } from '../cube/kit.ts';
import { createPlayer } from '../lib/twisty.ts';

/** 3D cube that plays an algorithm, by default on the case it solves. It waits at the start for the play button. */
export default function Player({ alg, puzzle, scramble, setup, mask }: {
  alg: string;
  puzzle: Puzzle;
  /** Scramble done beforehand, white on top. Used instead of `setup`. */
  scramble?: string;
  /** Moves done beforehand on a solved cube, last layer on top. By default, what `alg` solves. */
  setup?: string;
  /** Which stickers to show, for each kind of piece. */
  mask?: TwistyPlayerConfig['experimentalStickeringMaskOrbits'];
}) {
  const { t } = useTranslation();
  const box = useRef<HTMLDivElement>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let stop = false;
    let player: TwistyPlayer | undefined;
    const { toPlayer } = kitOf(puzzle);
    createPlayer(puzzle, {
      // z2 puts yellow on top, like the pictures.
      experimentalSetupAlg: scramble ?? `z2 ${toPlayer(setup ?? setupFor(alg, puzzle))}`,
      alg: toPlayer(alg),
      ...(mask && { experimentalStickeringMaskOrbits: mask }),
    })
      .then((created) => {
        if (stop || !box.current) return;
        player = created;
        box.current.append(player);
      })
      .catch(() => setFailed(true));
    return () => {
      stop = true;
      player?.remove();
    };
  }, [alg, puzzle, scramble, setup, mask]);

  return (
    <div className="player" ref={box}>
      {failed && <p className="muted">{t('alg.playerFailed')}</p>}
    </div>
  );
}
