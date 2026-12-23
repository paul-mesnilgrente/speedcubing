/**
 * The skewb, on the same 54 slots as the cube: it only has corners and centres. The slots of the
 * edges always hold their own sticker, so that two states can be compared as they are.
 *
 * Every turn moves half of the puzzle around a corner. Two notations are in use, and both are needed:
 * - Scrambles follow the competition rules (WCA): R, U, L and B, around four corners that are not next to the front.
 * - Algorithms are read with a corner towards you: F, R, B and L turn the four corners of the top layer,
 *   from the front one. Small letters turn the corner below. Everything here uses this one.
 */
import { apply as turnCube, faceOf, ORIENTATIONS, pieceSize, SLOTS, SOLVED, type Face, type Move, type State } from './engine.ts';

type Vec = readonly number[];
const AXES: Record<string, Vec> = {
  F: [1, 1, 1], R: [1, 1, -1], B: [-1, 1, -1], L: [-1, 1, 1],
  f: [1, -1, 1], r: [1, -1, -1], b: [-1, -1, -1], l: [-1, -1, 1],
};
const dot = (a: Vec, b: Vec) => a.reduce((n, v, k) => n + v * b[k]!, 0);

/** Turns a point clockwise around a corner, as seen from outside. */
function twist(v: Vec, [x, y, z]: Vec): number[] {
  // The axes follow each other one way or the other, depending on the corner.
  const s = x! * y! * z!;
  const [a, b, c] = [v[0]! * x!, v[1]! * y!, v[2]! * z!];
  const [p, q, r] = s > 0 ? [b, c, a] : [c, a, b];
  return [p! * x!, q! * y!, r! * z!];
}

const slotIndex = new Map(SLOTS.map((s, i) => [[...s.pos, ...s.normal].map((v) => v + 0).join(), i]));
/** For each turn: which slot the sticker now in slot i came from. */
const SOURCES = new Map<string, number[]>();
for (const [name, axis] of Object.entries(AXES)) {
  const from: number[] = [...SOLVED];
  SLOTS.forEach(({ pos, normal }, i) => {
    if (pieceSize(i) === 2 || dot(pos, axis) <= 0) return;
    from[slotIndex.get([...twist(pos, axis), ...twist(normal, axis)].map((v) => v + 0).join())!] = i;
  });
  SOURCES.set(`${name}1`, from).set(`${name}3`, from.map((_, i) => from.indexOf(i)));
}

const isRotation = (m: Move) => 'xyz'.includes(m.family);
const PIECES = SOLVED.filter((i) => pieceSize(i) !== 2);
export const CORNER_SLOTS = SOLVED.filter((i) => pieceSize(i) === 3);
export const CENTRE_SLOTS = SOLVED.filter((i) => pieceSize(i) === 1);

function parse(text: string, letters: string): Move[] | null {
  const moves: Move[] = [];
  const rest = text.replace(/[‘’`´]/g, "'").replace(/[()[\]]/g, ' ').replace(/([A-Za-z])([123]?)('?)/g, (all, family, count, prime) => {
    const n = Number(count || 1);
    if ('xyz'.includes(family)) moves.push({ family, amount: (prime ? 4 - n : n) as Move['amount'] });
    // Three turns bring a corner back, so two are one the other way.
    else if (letters.includes(family) && n < 3) moves.push({ family, amount: (n === 1) === !prime ? 1 : 3 });
    else return all;
    return ' ';
  });
  return rest.trim() ? null : moves;
}
/** Reads an algorithm. Returns null when it is not valid. */
export const parseSkewb = (text: string) => parse(text, 'FRBLfrbl');

const FROM_WCA: Record<string, string> = { R: 'r', U: 'B', L: 'l', B: 'b' };
const TO_WCA = Object.fromEntries(Object.entries(FROM_WCA).map(([a, b]) => [b, a]));
const rename = (moves: Move[], names: Record<string, string>) => moves.map((m) => ({ ...m, family: names[m.family] ?? m.family }));
/** Reads a scramble, in the notation of competitions. */
export function parseWca(text: string): Move[] | null {
  const moves = parse(text, 'RULB');
  return moves && rename(moves, FROM_WCA);
}
/** The same moves in the notation of competitions, which has no name for the others. */
export function toWca(moves: Move[]): Move[] {
  if (moves.some((m) => !isRotation(m) && !TO_WCA[m.family])) throw new Error('Not the moves of a scramble');
  return rename(moves, TO_WCA);
}
/** The same moves, one for one, as cubing.js calls them. */
export const toTwizzle = (moves: Move[]) => rename(moves, { ...TO_WCA, R: 'UR', B: 'U', L: 'UL', f: 'D' });

export function applySkewb(state: State, moves: Move[]): State {
  let s = state;
  for (const m of moves) {
    const before = s;
    if (!isRotation(m)) s = SOURCES.get(m.family + m.amount)!.map((i) => before[i]!);
    else s = turnCube(before, [m]).map((sticker, i) => (pieceSize(i) === 2 ? i : sticker));
  }
  return s;
}

/** Merges consecutive turns around the same corner, as in "R R" to "R'". */
export function simplifySkewb(moves: Move[]): Move[] {
  const out: Move[] = [];
  for (const m of moves) {
    const last = out.at(-1);
    if (last?.family !== m.family) {
      out.push(m);
      continue;
    }
    out.pop();
    if (isRotation(m)) {
      const amount = (last.amount + m.amount) % 4;
      if (amount) out.push({ ...m, amount: amount as Move['amount'] });
    } else if (last.amount === m.amount) out.push({ ...m, amount: m.amount === 1 ? 3 : 1 });
  }
  return out;
}

/* ---- How the puzzle is held ---- */

const turnsOf = (alg: string) => alg.split(' ').filter(Boolean).length;
const HOLDS = ORIENTATIONS.map((alg) => ({ alg: alg === 'x2 y2' ? 'z2' : alg }))
  .sort((a, b) => turnsOf(a.alg) - turnsOf(b.alg) || b.alg.localeCompare(a.alg))
  .map(({ alg }) => {
    const moves = parseSkewb(alg)!;
    const held = applySkewb(SOLVED, moves);
    return { alg, moves, held, name: SOLVED.map((i) => held.indexOf(i)) };
  });
const FRONT_CORNER = CORNER_SLOTS.filter((i) => SLOTS[i]!.pos.every((v) => v === 1));
/** The turn that takes the usual hold to this one, going by the front corner. R, U, L and B never move it. */
const holdBy = (state: State, corner = FRONT_CORNER) => HOLDS.find((h) => corner.every((i) => h.held[i] === state[i]))!;
export const holdSkewb = (state: State): string => holdBy(state).alg;
/** The same position with colours renamed so that the front corner is at home. */
export const viewSkewb = (state: State): State => renamed(state, holdBy(state));
const LOW_CORNER = CORNER_SLOTS.filter((i) => SLOTS[i]!.pos.join() === '1,-1,1');
/** As `viewSkewb`, going by a corner at the bottom: a finished layer there gets the colours of the usual one. */
export const viewByBottom = (state: State): State => renamed(state, holdBy(state, LOW_CORNER));
function renamed(state: State, { name }: (typeof HOLDS)[number]): State {
  return state.map((s, i) => (pieceSize(i) === 2 ? i : name[s]!));
}

export const isSkewbSolved = (state: State) => viewSkewb(state).every((s, i) => s === i);

/** Whether these pieces are at home once the puzzle is held in some way, and which way. */
export const holdWithHome = (state: State, slots: number[]) =>
  // Turning a solved puzzle also tells which slot each sticker comes from.
  HOLDS.find((h) => slots.every((i) => state[h.held[i]!] === i))?.moves;

const layerOf = (face: Face) => {
  const { normal } = SLOTS[PIECES.find((i) => pieceSize(i) === 1 && faceOf(i) === face)!]!;
  return PIECES.filter((i) => dot(SLOTS[i]!.pos, normal) === 1);
};
/** The centre and the four corners of each face, with all their stickers. */
export const LAYERS = Object.fromEntries((['U', 'R', 'F', 'D', 'L', 'B'] as const).map((f) => [f, layerOf(f)])) as Record<Face, number[]>;

/**
 * How to hold a solved skewb, before undoing the algorithm, to get the case it solves with the
 * finished layer at the bottom.
 */
export function holdBeforeSkewb(undo: Move[]): Move[] {
  const found = HOLDS.find((h) => {
    const s = applySkewb(applySkewb(SOLVED, h.moves), undo);
    return LAYERS.D.every((i) => s[i] === i);
  });
  if (!found) throw new Error('Not an algorithm for a case with the bottom layer done');
  return found.moves;
}

/* ---- Searches ---- */

/** Four turns are enough to reach everything: the others are one of them and a turn of the whole puzzle. */
const TURNS: Move[] = ['r', 'l', 'B', 'b'].flatMap((family) => [{ family, amount: 1 }, { family, amount: 3 }] as Move[]);
const START = TURNS.length;
const undo = (turn: number) => turn ^ 1;
const TARGETS = TURNS.map((m) => {
  const after = applySkewb(SOLVED, [m]);
  return SOLVED.map((i) => after.indexOf(i));
});
type Level = Map<string, number>; // where the followed stickers are -> the turn that led there
const move = (key: string, turn: number) => {
  let to = '';
  for (let i = 0; i < key.length; i++) to += String.fromCharCode(TARGETS[turn]![key.charCodeAt(i)]!);
  return to;
};
const keyOf = (state: State, stickers: number[]) => String.fromCharCode(...stickers.map((s) => state.indexOf(s)));
function expand(levels: Level[]): Level {
  const last = levels.at(-1)!;
  const next: Level = new Map();
  for (const [key, turn] of last) {
    for (let m = 0; m < TURNS.length; m++) {
      if (m >> 1 === turn >> 1) continue;
      const to = move(key, m);
      if (!next.has(to) && !last.has(to) && !levels.at(-2)?.has(to)) next.set(to, m);
    }
  }
  return next;
}
/** The turns from the start of a search to a position, last first. */
function trace(levels: Level[], depth: number, key: string): number[] {
  const path: number[] = [];
  for (let d = depth; d > 0; d--) {
    const m = levels[d]!.get(key)!;
    path.push(m);
    key = move(key, undo(m));
  }
  return path;
}

/** One sticker of each piece says where the whole piece is. */
const FOLLOWED = PIECES.filter((i) => pieceSize(i) === 1 || 'UD'.includes(faceOf(i)));
const fromSolved: Level[] = [new Map([[keyOf(SOLVED, FOLLOWED), START]])];

/** The shortest solution, searched from both ends. Any skewb takes 11 turns at most. */
export function shortestSkewb(state: State): Move[] {
  const fromState: Level[] = [new Map([[keyOf(viewSkewb(state), FOLLOWED), START]])];
  for (let total = 0; total <= 11; total++) {
    if (total) {
      const side = fromState.length < fromSolved.length ? fromState : fromSolved;
      if (fromState.length + fromSolved.length - 2 < total) side.push(expand(side));
    }
    const a = Math.min(fromState.length - 1, total);
    const b = total - a;
    if (b >= fromSolved.length) continue;
    const [small, large] = fromState[a]!.size < fromSolved[b]!.size ? [fromState[a]!, fromSolved[b]!] : [fromSolved[b]!, fromState[a]!];
    for (const key of small.keys()) {
      if (large.has(key)) return [...trace(fromState, a, key).reverse(), ...trace(fromSolved, b, key).map(undo)].map((m) => TURNS[m]!);
    }
  }
  throw new Error('No solution found');
}

/** The fewest turns that finish the layer of this colour, then how to turn it to the bottom. */
export function firstLayer(state: State, colour: Face): { moves: Move[]; hold: Move[] } {
  const followed = LAYERS[colour].filter((i) => faceOf(i) === colour);
  // The layer can be finished on any side, as long as its pieces go together.
  const goals = new Map(HOLDS.map((h) => [keyOf(h.held, followed), h]));
  const levels: Level[] = [new Map([[keyOf(state, followed), START]])];
  for (let depth = 0; ; depth++) {
    const key = [...levels[depth]!.keys()].find((k) => goals.has(k));
    if (key) {
      const moves = trace(levels, depth, key).reverse().map((m) => TURNS[m]!);
      const end = applySkewb(state, moves);
      const hold = HOLDS.find((h) => {
        const s = applySkewb(end, h.moves);
        return followed.every((i) => faceOf(s.indexOf(i)) === 'D');
      })!;
      return { moves, hold: hold.moves };
    }
    levels.push(expand(levels));
    if (!levels.at(-1)!.size) throw new Error('No solution found');
  }
}

/** The same turns, for someone who holds the puzzle this way from the start. */
export function heldBy(moves: Move[], hold: Move[]): Move[] {
  return moves.map((m) => {
    if (isRotation(m)) throw new Error('Only turns can be renamed');
    // The corner it goes around is found again by where the hold takes its stickers.
    const corner = CORNER_SLOTS.find((i) => SLOTS[i]!.pos.every((v, k) => v === AXES[m.family]![k]))!;
    const { pos } = SLOTS[applySkewb(SOLVED, hold).indexOf(corner)]!;
    return { ...m, family: Object.keys(AXES).find((name) => AXES[name]!.every((v, k) => v === pos[k]))! };
  });
}
