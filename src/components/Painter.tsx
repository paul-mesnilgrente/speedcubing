import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { Puzzle } from '../algs/catalog.ts';
import { faceOf, SOLVED, type Face, type State } from '../cube/engine.ts';
import { readPaint, usedSlots, type Paint, type PaintError } from '../cube/pieces.ts';
import { WHITE_TOP } from './CubeView.tsx';
import { SKEWB_NET, skewbNetPoints } from './SkewbView.tsx';

const ORIGINS: Record<Face, [number, number]> = { U: [1, 0], L: [0, 1], F: [1, 1], R: [2, 1], B: [3, 1], D: [1, 2] };

/** The colours to choose from, white first. */
export function Swatches({ label, value, onChange, left }: { label: string; value: Face; onChange: (f: Face) => void; left?: (f: Face) => number }) {
  const { t } = useTranslation();
  return (
    <div className="swatches" role="group" aria-label={label}>
      {(['U', 'D', 'F', 'B', 'R', 'L'] as const).map((f) => (
        <button key={f} type="button" aria-pressed={f === value} aria-label={t(`cube.colours.${WHITE_TOP[f]}`)} title={t(`cube.colours.${WHITE_TOP[f]}`)}
          onClick={() => onChange(f)} style={{ background: `var(--sticker-${WHITE_TOP[f]})` }} className={`swatch swatch-${WHITE_TOP[f]}`}>
          {left?.(f)}
        </button>
      ))}
    </div>
  );
}

/** Lets the user copy the colours of the cube in their hands. */
export function Painter({ puzzle, onDone, onCancel }: { puzzle: Puzzle; onDone: (state: State) => void; onCancel: () => void }) {
  const { t } = useTranslation();
  const size = puzzle === '222' ? 2 : 3;
  const slots = usedSlots(puzzle);
  const blank = (): Paint => SOLVED.map((i) => (puzzle === '333' && i % 9 === 4 ? faceOf(i) : null));
  const [paint, setPaint] = useState<Paint>(blank);
  const [colour, setColour] = useState<Face>('U');
  const [problem, setProblem] = useState<{ error: PaintError; slots: number[] } | null>(null);
  const used = (f: Face) => paint.filter((c) => c === f).length;
  const gap = size + 0.25;
  const skewb = puzzle === 'skewb';

  const fill = (i: number) => {
    setProblem(null);
    setPaint(paint.map((c, k) => (k === i ? (c === colour ? null : colour) : c)));
  };
  const submit = () => {
    const read = readPaint(paint, puzzle);
    if ('error' in read) setProblem(read);
    else onDone(read.state);
  };

  return (
    <div className="painter">
      <h2>{t('cube.painter.title')}</h2>
      <p className="muted">{t(`cube.painter.text.${puzzle}`)}</p>
      <Swatches label={t('cube.painter.palette')} value={colour} onChange={setColour} left={(f) => (skewb ? 5 : size * size) - used(f)} />
      <svg viewBox={skewb ? SKEWB_NET : `-0.05 -0.05 ${gap * 4 - 0.15} ${gap * 3 - 0.15}`} className="paint-net">
        {SOLVED.map((i) => {
          const centre = puzzle === '333' && i % 9 === 4;
          if (!centre && !slots.includes(i)) return null;
          const face = faceOf(i);
          const k = size === 3 ? 1 : 0.5;
          const c = paint[i];
          const shape = {
            x: ORIGINS[face][0] * gap + (i % 3) * k + 0.04, y: ORIGINS[face][1] * gap + Math.floor((i % 9) / 3) * k + 0.04,
            width: 0.92, height: 0.92, rx: 0.1,
            fill: `var(--sticker-${c ? WHITE_TOP[c] : 'blank'})`,
          };
          if (centre) return <rect key={i} {...shape} className="sticker" />;
          const name = t('cube.painter.square', {
            face: t(`cube.painter.faces.${face}`), n: slots.filter((s) => faceOf(s) === face).indexOf(i) + 1,
            colour: c ? t(`cube.colours.${WHITE_TOP[c]}`) : t('cube.painter.blank'),
          });
          const Shape = skewb ? 'polygon' : 'rect';
          return (
            <Shape key={i} {...(skewb ? { points: skewbNetPoints(i), fill: shape.fill } : shape)} role="button" tabIndex={0} aria-label={name}
              className={problem?.slots.includes(i) ? 'sticker is-wrong' : 'sticker'}
              onClick={() => fill(i)}
              onKeyDown={(e) => {
                if (e.key !== 'Enter' && e.key !== ' ') return;
                e.preventDefault();
                fill(i);
              }} />
          );
        })}
      </svg>
      <p role="alert" className="bad">{problem && t(`cube.painter.errors.${problem.error}`)}</p>
      <div className="row">
        <button type="button" className="button primary" onClick={submit}>{t('cube.painter.done')}</button>
        <button type="button" className="button" onClick={() => { setPaint(blank()); setProblem(null); }}>{t('cube.clear')}</button>
        <button type="button" className="button quiet" onClick={onCancel}>{t('cube.painter.cancel')}</button>
      </div>
    </div>
  );
}
