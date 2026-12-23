import { faceOf, pieceSize, SLOTS, type State } from '../cube/engine.ts';

type Point = [number, number];
/** The outline of a sticker on its face, which goes from -1 to 1 both ways: a diamond in the middle, a triangle in each corner. */
export function skewbSticker(slot: number): Point[] {
  const [c, r] = [(slot % 3) - 1, Math.floor((slot % 9) / 3) - 1];
  const points: Point[] = pieceSize(slot) === 1 ? [[0, -1], [1, 0], [0, 1], [-1, 0]] : [[c, 0], [c, r], [0, r]];
  return shrink(points, 0.07);
}
/** Moves each side inwards by the same distance, so that the gaps between stickers are even. */
function shrink(points: Point[], by: number): Point[] {
  const turn = Math.sign(points.reduce((n, [x, y], i) => {
    const [u, v] = points[(i + 1) % points.length]!;
    return n + x * v - u * y;
  }, 0));
  const sides = points.map(([x, y], i) => {
    const [u, v] = points[(i + 1) % points.length]!;
    const length = Math.hypot(u - x, v - y);
    const [a, b] = [(-(v - y) / length) * turn, ((u - x) / length) * turn];
    return { a, b, d: a * x + b * y + by };
  });
  return sides.map((s, i) => {
    const p = sides.at(i - 1)!;
    const det = p.a * s.b - s.a * p.b;
    return [(p.d * s.b - s.d * p.b) / det, (p.a * s.d - s.a * p.d) / det];
  });
}
const join = (points: Point[]) => points.map((p) => p.map((v) => v.toFixed(3)).join()).join(' ');

const visible = (state: State) => state.map((sticker, slot) => ({ sticker, slot })).filter(({ slot }) => pieceSize(slot) !== 2);
/** A point of a face, in space. */
function inSpace(slot: number, [c, r]: Point): [number, number, number] {
  const middle = Math.floor(slot / 9) * 9 + 4;
  const [o, col, row] = [SLOTS[middle]!.pos, SLOTS[middle + 1]!.pos, SLOTS[middle + 3]!.pos];
  return [0, 1, 2].map((k) => o[k]! + c * (col[k]! - o[k]!) + r * (row[k]! - o[k]!)) as [number, number, number];
}

interface Props {
  state: State;
  colour: (sticker: number) => string;
}

/** The skewb seen from above its front corner. */
export function SkewbCornerView({ state, colour }: Props) {
  const flat = ([x, y, z]: [number, number, number]): Point => [(x - z) * (Math.sqrt(3) / 2), (x + z) / 2 - y];
  return (
    <svg viewBox="-1.83 -2.1 3.66 4.2" aria-hidden="true">
      {visible(state).filter(({ slot }) => 'URF'.includes(faceOf(slot))).map(({ sticker, slot }) => (
        <polygon key={slot} points={join(skewbSticker(slot).map((p) => flat(inSpace(slot, p))))} fill={colour(sticker)} className="sticker" />
      ))}
    </svg>
  );
}

/** The face on top, with the upper half of the sides folded out. The corner held at the front is at the bottom of the picture. */
export function SkewbTopView({ state, colour }: Props) {
  const FOLD = 0.62;
  return (
    <svg viewBox="-1.95 -1.95 3.9 3.9" aria-hidden="true">
      {visible(state).map(({ sticker, slot }) => {
        const { pos: [, y], normal: [nx, ny, nz] } = SLOTS[slot]!;
        if (ny < 0 || y < 0) return null;
        const points = skewbSticker(slot).map((p): Point => {
          const [px, py, pz] = inSpace(slot, p);
          const out = ny ? 0 : (1 - Math.max(py, 0.07)) * FOLD + 0.04;
          const [x, z] = [px + nx * out, pz + nz * out];
          return [(x - z) / Math.SQRT2, (x + z) / Math.SQRT2];
        });
        return <polygon key={slot} points={join(points)} fill={colour(sticker)} className="sticker" />;
      })}
    </svg>
  );
}

const ORIGINS: Record<string, Point> = { U: [1, 0], L: [0, 1], F: [1, 1], R: [2, 1], B: [3, 1], D: [1, 2] };
export const SKEWB_NET = '-0.05 -0.05 8.85 6.6';
/** The outline of a sticker with the six faces laid flat. */
export const skewbNetPoints = (slot: number) => {
  const [x, y] = ORIGINS[faceOf(slot)]!;
  return join(skewbSticker(slot).map(([c, r]) => [x * 2.25 + 1 + c, y * 2.25 + 1 + r]));
};
export function SkewbNet({ state, colour }: Props) {
  return (
    <svg viewBox={SKEWB_NET} aria-hidden="true">
      {visible(state).map(({ sticker, slot }) => <polygon key={slot} points={skewbNetPoints(slot)} fill={colour(sticker)} className="sticker" />)}
    </svg>
  );
}
