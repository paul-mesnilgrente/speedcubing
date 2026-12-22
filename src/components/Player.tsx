import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { setupFor, type Puzzle } from '../algs/catalog.ts';

/** Animated 3D cube that plays an algorithm on the case it solves, or after the given setup moves. */
export default function Player({ alg, puzzle, setup }: { alg: string; puzzle: Puzzle; setup?: string }) {
  const { t } = useTranslation();
  const box = useRef<HTMLDivElement>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let stop = false;
    let player: HTMLElement | undefined;
    import('cubing/twisty')
      .then(({ TwistyPlayer }) => {
        if (stop || !box.current) return;
        player = new TwistyPlayer({
          puzzle: puzzle === '222' ? '2x2x2' : '3x3x3',
          // z2 puts yellow on top, like the pictures.
          experimentalSetupAlg: setup ?? `z2 ${setupFor(alg)}`,
          alg,
          background: 'none',
          hintFacelets: 'none',
          controlPanel: 'bottom-row',
          viewerLink: 'none',
          tempoScale: 1.5,
          cameraLatitude: 32,
          cameraLongitude: 28,
        });
        box.current.append(player);
      })
      .catch(() => setFailed(true));
    return () => {
      stop = true;
      player?.remove();
    };
  }, [alg, puzzle, setup]);

  return (
    <div className="player" ref={box}>
      {failed && <p className="muted">{t('alg.playerFailed')}</p>}
    </div>
  );
}
