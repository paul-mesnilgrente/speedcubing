/**
 * Sticker-level simulation of a 3x3. A 2x2 is the same cube with only its corners looked at.
 *
 * A state maps each of the 54 slots to the id of the sticker that sits there, so views can tell
 * pieces apart, not only colours. Slot and sticker ids go face by face, in the order of FACES.
 */
export const FACES = ['U', 'R', 'F', 'D', 'L', 'B'] as const;
export type Face = (typeof FACES)[number];
export type State = readonly number[];
type Vec = readonly [number, number, number];

/** For each face: its normal (x right, y up, z front), then the directions of its columns and rows. */
const FRAMES: Record<Face, [Vec, Vec, Vec]> = {
  U: [[0, 1, 0], [1, 0, 0], [0, 0, 1]],
  R: [[1, 0, 0], [0, 0, -1], [0, -1, 0]],
  F: [[0, 0, 1], [1, 0, 0], [0, -1, 0]],
  D: [[0, -1, 0], [1, 0, 0], [0, 0, -1]],
  L: [[-1, 0, 0], [0, 0, 1], [0, -1, 0]],
  B: [[0, 0, -1], [-1, 0, 0], [0, -1, 0]],
};

interface Slot {
  pos: Vec;
  normal: Vec;
}

export const SLOTS: Slot[] = FACES.flatMap((face) => {
  const [n, col, row] = FRAMES[face];
  return Array.from({ length: 9 }, (_, i) => {
    const c = (i % 3) - 1;
    const r = Math.floor(i / 3) - 1;
    const at = (k: 0 | 1 | 2) => n[k] + c * col[k] + r * row[k];
    return { pos: [at(0), at(1), at(2)] as Vec, normal: n };
  });
});

const slotKey = (pos: Vec, normal: Vec) => [...pos, ...normal].map((v) => v + 0).join();
const slotIndex = new Map(SLOTS.map((s, i) => [slotKey(s.pos, s.normal), i]));

export const SOLVED: State = SLOTS.map((_, i) => i);
export const faceOf = (sticker: number): Face => FACES[Math.floor(sticker / 9)]!;
/** 1 for a centre, 2 for an edge, 3 for a corner. */
export const pieceSize = (sticker: number) =>
  SLOTS[sticker]!.pos.reduce((n, v) => n + Math.abs(v), 0);

const turns: Record<'x' | 'y' | 'z', (v: Vec) => Vec> = {
  x: ([x, y, z]) => [x, z, -y],
  y: ([x, y, z]) => [-z, y, x],
  z: ([x, y, z]) => [y, -x, z],
};

/** axis, number of clockwise quarter turns around that axis, layers that move */
const MOVES: Record<string, ['x' | 'y' | 'z', number, number[]]> = {
  U: ['y', 1, [1]], D: ['y', 3, [-1]], u: ['y', 1, [0, 1]], d: ['y', 3, [-1, 0]], E: ['y', 3, [0]],
  R: ['x', 1, [1]], L: ['x', 3, [-1]], r: ['x', 1, [0, 1]], l: ['x', 3, [-1, 0]], M: ['x', 3, [0]],
  F: ['z', 1, [1]], B: ['z', 3, [-1]], f: ['z', 1, [0, 1]], b: ['z', 3, [-1, 0]], S: ['z', 1, [0]],
  x: ['x', 1, [-1, 0, 1]], y: ['y', 1, [-1, 0, 1]], z: ['z', 1, [-1, 0, 1]],
};

/** For each move and amount: which slot the sticker now in slot i came from. */
const sources = new Map<string, number[]>();
for (const [name, [axis, quarter, layers]] of Object.entries(MOVES)) {
  const k = { x: 0, y: 1, z: 2 }[axis];
  for (const amount of [1, 2, 3]) {
    const from = SLOTS.map((_, i) => i);
    SLOTS.forEach((slot, i) => {
      if (!layers.includes(slot.pos[k]!)) return;
      let { pos, normal } = slot;
      for (let q = 0; q < (quarter * amount) % 4; q++) {
        pos = turns[axis](pos);
        normal = turns[axis](normal);
      }
      from[slotIndex.get(slotKey(pos, normal))!] = i;
    });
    sources.set(name + amount, from);
  }
}

export interface Move {
  family: string;
  amount: 1 | 2 | 3;
}

/** Returns null when the text is not a valid algorithm. */
export function parseAlg(text: string): Move[] | null {
  const clean = text.replace(/[‘’`´]/g, "'").replace(/[()[\]]/g, ' ');
  const moves: Move[] = [];
  const rest = clean.replace(/([UDLRFB]w|[UDLRFBudlrfbMESxyz])([123]?)('?)/g, (_, name, count, prime) => {
    const family = name.endsWith('w') ? name[0].toLowerCase() : name;
    const n = Number(count || 1);
    moves.push({ family, amount: (prime ? 4 - n : n) as Move['amount'] });
    return ' ';
  });
  return rest.trim() ? null : moves;
}

export const formatMove = (m: Move) => m.family + ['', '', '2', "'"][m.amount];
export const formatAlg = (moves: Move[]) => moves.map(formatMove).join(' ');

function parse(alg: string | Move[]): Move[] {
  if (typeof alg !== 'string') return alg;
  const moves = parseAlg(alg);
  if (!moves) throw new Error(`Invalid algorithm: ${alg}`);
  return moves;
}

export const invert = (alg: string | Move[]): Move[] =>
  parse(alg).toReversed().map((m) => ({ ...m, amount: (4 - m.amount) as Move['amount'] }));

export function apply(state: State, alg: string | Move[]): State {
  let s = state;
  for (const m of parse(alg)) {
    const before = s;
    s = sources.get(m.family + m.amount)!.map((i) => before[i]!);
  }
  return s;
}

/** Merges consecutive turns of the same layer, as in "U U2" to "U'". */
export function simplify(alg: Move[]): Move[] {
  const out: Move[] = [];
  for (const m of alg) {
    const last = out.at(-1);
    if (last?.family !== m.family) {
      out.push(m);
      continue;
    }
    out.pop();
    const amount = (last.amount + m.amount) % 4;
    if (amount) out.push({ family: m.family, amount: amount as Move['amount'] });
  }
  return out;
}

export const ORIENTATIONS = ['', 'x', 'x2', "x'", 'z', "z'"].flatMap((a) =>
  ['', 'y', 'y2', "y'"].map((b) => `${a} ${b}`.trim()),
);

const CENTRES = [4, 13, 22, 31, 40, 49];
const centresHome = (s: State) => CENTRES.every((c) => s[c] === c);
const BOTTOM_CORNERS = SOLVED.filter((i) => faceOf(i) === 'D' && pieceSize(i) === 3);

/** Turns the whole cube back to its usual orientation. */
export function normalise(state: State): State {
  for (const o of ORIENTATIONS) {
    const s = apply(state, o);
    if (centresHome(s)) return s;
  }
  throw new Error('Centres are not in a reachable position');
}

/**
 * How to hold a solved cube, before undoing the algorithm, to get the case it solves with the last
 * layer on top. A 2x2 has no centres, so it is held by its bottom face, which every 2x2 case has done.
 */
export function holdBefore(alg: string, size: 2 | 3 = 3): string {
  const undo = invert(alg);
  let best = '';
  let most = -1;
  for (const o of ORIENTATIONS) {
    const s = apply(apply(SOLVED, o), undo);
    if (size === 3 && centresHome(s)) return o;
    if (size === 3 || !BOTTOM_CORNERS.every((c) => faceOf(s[c]!) === 'D')) continue;
    const home = BOTTOM_CORNERS.filter((c) => s[c] === c).length;
    if (home > most) [best, most] = [o, home];
  }
  if (size === 3 || most < 0) throw new Error(`Not an algorithm for a case with the bottom done: ${alg}`);
  return best;
}

/** The state, held in the usual orientation, that the algorithm solves. */
export const stateSolvedBy = (alg: string, size: 2 | 3 = 3): State =>
  apply(apply(SOLVED, holdBefore(alg, size)), invert(alg));
