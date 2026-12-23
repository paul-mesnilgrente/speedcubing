import { apply, faceOf, pieceSize, SLOTS, type Face, type State } from '../cube/engine.ts';
import type { Goal } from '../cube/goals.ts';
import type { AlgCase, Puzzle } from '../algs/catalog.ts';
import { SkewbCornerView, SkewbNet, SkewbTopView } from './SkewbView.tsx';

export type Paint = (sticker: number) => Face | 'off' | 'blank';

/** Which stickers matter for a goal. The others are greyed out, as on algorithm sheets. */
const PAINT: Record<Goal, Paint> = {
  f2l: (s) => (SLOTS[s]!.pos[1] === 1 && pieceSize(s) > 1 ? 'off' : faceOf(s)),
  eoll: (s) => (pieceSize(s) === 3 ? 'blank' : faceOf(s) === 'U' ? 'U' : 'off'),
  oll: (s) => (faceOf(s) === 'U' ? 'U' : 'off'),
  cpll: (s) => (faceOf(s) === 'U' || pieceSize(s) === 3 ? faceOf(s) : 'off'),
  pll: faceOf,
  '2x2-oll': (s) => (faceOf(s) === 'U' ? 'U' : 'off'),
  '2x2-solved': faceOf,
  'skewb-corners': (s) => (faceOf(s) === 'U' && pieceSize(s) === 3 ? 'U' : pieceSize(s) === 3 ? 'off' : 'blank'),
  'skewb-face': (s) => (faceOf(s) === 'U' ? 'U' : 'off'),
  'skewb-solved': faceOf,
};

/** Practice colours: last layer yellow on top, green in front. */
const YELLOW_TOP: Record<Face, string> = { U: 'yellow', D: 'white', F: 'green', B: 'blue', R: 'orange', L: 'red' };
/** Scrambling colours: white on top, green in front. */
export const WHITE_TOP: Record<Face, string> = { U: 'white', D: 'yellow', F: 'green', B: 'blue', R: 'red', L: 'orange' };
const fill = (c: ReturnType<Paint>, colours = YELLOW_TOP) =>
  `var(--sticker-${c === 'off' || c === 'blank' ? c : colours[c]})`;

/** Any puzzle, seen from above its front corner or from right above, with one row of the sides folded out. */
export function PuzzleView({ puzzle, state, paint, view }: { puzzle: Puzzle; state: State; paint: Paint; view: 'corner' | 'top' }) {
  if (puzzle === 'skewb') {
    const View = view === 'top' ? SkewbTopView : SkewbCornerView;
    return <View state={state} colour={(s) => fill(paint(s))} />;
  }
  const size = puzzle === '222' ? 2 : 3;
  return view === 'top' ? <TopView state={state} paint={paint} size={size} depth={1} /> : <CornerView state={state} paint={paint} size={size} />;
}

const HALF = Math.sqrt(3) / 2;

/** The cube seen from above its front right edge. */
export function CornerView({ state, paint, size = 3 }: { state: State; paint: Paint; size?: 2 | 3 }) {
  const project = ([x, y, z]: number[]) => `${((x! - z!) * HALF).toFixed(3)},${((x! + z!) / 2 - y!).toFixed(3)}`;
  return (
    <svg viewBox="-2.75 -3.15 5.5 6.3" aria-hidden="true">
      {SLOTS.map(({ pos, normal }, i) => {
        const axis = normal.findIndex((v) => v === 1);
        if (axis < 0 || (size === 2 && pieceSize(i) !== 3)) return null;
        const half = size === 3 ? 0.5 : 0.75;
        const [a, b] = [0, 1, 2].filter((k) => k !== axis) as [number, number];
        const corners = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([da, db]) => {
          const p: number[] = [...pos];
          p[axis] = 1.5;
          p[a] = p[a]! * (1.5 - half) + da! * (half - 0.04);
          p[b] = p[b]! * (1.5 - half) + db! * (half - 0.04);
          return project(p);
        });
        return <polygon key={i} points={corners.join(' ')} fill={fill(paint(state[i]!))} className="sticker" />;
      })}
    </svg>
  );
}

/** The top face, with the sides folded out around it. */
export function TopView({ state, paint, size, depth }: { state: State; paint: Paint; size: 2 | 3; depth: number }) {
  const place = (v: number) => (size === 3 ? v + 1 : (v + 1) / 2);
  const rim = 0.34;
  const span = size + 2 * (depth * rim + 0.08);
  return (
    <svg viewBox={`${-(span - size) / 2} ${-(span - size) / 2} ${span} ${span}`} aria-hidden="true">
      {SLOTS.map(({ pos: [x, y, z], normal: [nx, ny, nz] }, i) => {
        if (size === 2 && pieceSize(i) !== 3) return null;
        const colour = fill(paint(state[i]!));
        if (ny === 1) {
          return <rect key={i} x={place(x) + 0.04} y={place(z) + 0.04} width={0.92} height={0.92} rx={0.1} fill={colour} className="sticker" />;
        }
        const level = size === 3 ? 1 - y : (1 - y) / 2;
        if (ny !== 0 || level >= depth) return null;
        const out = level * rim + 0.08;
        const long = 0.84;
        const thin = rim - 0.06;
        const along = place(nx ? z : x) + 0.08;
        const across = nx + nz > 0 ? size + out : -out - thin;
        return nx ? (
          <rect key={i} x={across} y={along} width={thin} height={long} rx={0.06} fill={colour} className="sticker" />
        ) : (
          <rect key={i} x={along} y={across} width={long} height={thin} rx={0.06} fill={colour} className="sticker" />
        );
      })}
    </svg>
  );
}

/** Turns the whole cube so that the slot is seen at the front right. */
const FACE_SLOT = { fr: '', fl: "y'", bl: 'y2', br: 'y' };

/** A case as in the library, or as `state` when it is seen from another side. */
export function CaseView({ c, state = c.state, className = '' }: { c: AlgCase; state?: State; className?: string }) {
  const paint = PAINT[c.goal];
  if (c.puzzle === 'skewb') return <span className={`cube ${className}`}><PuzzleView puzzle={c.puzzle} state={state} paint={paint} view="top" /></span>;
  const size = c.puzzle === '222' ? 2 : 3;
  // EG and Ortega cases also depend on the bottom layer, so show it when it is not solved.
  const bottom = c.goal === '2x2-solved' && !SLOTS.every((s, i) => s.pos[1] === 1 || pieceSize(i) !== 3 || c.state[i] === i);
  return (
    <span className={`cube ${className}`}>
      {c.goal === 'f2l' ? <CornerView state={apply(state, FACE_SLOT[c.slot ?? 'fr'])} paint={paint} /> : <TopView state={state} paint={paint} size={size} depth={bottom ? 2 : 1} />}
    </span>
  );
}

/** All six faces laid flat, to check a scramble. */
export function NetView({ state, puzzle }: { state: State; puzzle: Puzzle }) {
  if (puzzle === 'skewb') return <span className="cube net"><SkewbNet state={state} colour={(s) => fill(faceOf(s), WHITE_TOP)} /></span>;
  const size = puzzle === '222' ? 2 : 3;
  const origins: Record<Face, [number, number]> = { U: [1, 0], L: [0, 1], F: [1, 1], R: [2, 1], B: [3, 1], D: [1, 2] };
  const gap = size + 0.25;
  return (
    <span className="cube net">
      <svg viewBox={`0 0 ${gap * 4 - 0.25} ${gap * 3 - 0.25}`} aria-hidden="true">
        {state.map((sticker, i) => {
          if (size === 2 && pieceSize(i) !== 3) return null;
          const [fx, fy] = origins[faceOf(i)];
          const col = i % 3;
          const row = Math.floor((i % 9) / 3);
          const k = size === 3 ? 1 : 0.5;
          return (
            <rect key={i} x={fx * gap + col * k + 0.04} y={fy * gap + row * k + 0.04} width={0.92} height={0.92} rx={0.1}
              fill={fill(faceOf(sticker), WHITE_TOP)} className="sticker" />
          );
        })}
      </svg>
    </span>
  );
}

