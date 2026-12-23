/** What depends on the puzzle: its moves, how they are written, and when it is solved. */
import type { Puzzle } from '../algs/catalog.ts';
import { apply, formatAlg, parseAlg, simplify, type Move, type State } from './engine.ts';
import { isSolved } from './frame.ts';
import { applySkewb, isSkewbSolved, parseSkewb, parseWca, simplifySkewb, toTwizzle, toWca } from './skewb.ts';

export interface Kit {
  /** Reads an algorithm. Returns null when it is not valid. */
  parse: (text: string) => Move[] | null;
  apply: (state: State, alg: string | Move[]) => State;
  simplify: (moves: Move[]) => Move[];
  /** Scrambles of the skewb are written in another notation than algorithms. */
  readScramble: (text: string) => Move[] | null;
  writeScramble: (moves: Move[]) => string;
  /** An algorithm as the 3D player reads it, move for move. */
  toPlayer: (alg: string) => string;
  isSolved: (state: State) => boolean;
}

const cube = (size: 2 | 3): Kit => {
  /** A 2x2 has no middle layers, so moves that need one are refused. */
  const read = (text: string) => {
    const moves = parseAlg(text);
    return size === 2 && moves?.some((m) => !'UDLRFBxyz'.includes(m.family)) ? null : moves;
  };
  return {
    parse: parseAlg, apply, simplify, readScramble: read, writeScramble: formatAlg, toPlayer: (alg) => alg,
    isSolved: (state) => isSolved(state, size),
  };
};

const must = (alg: string) => {
  const moves = parseSkewb(alg);
  if (!moves) throw new Error(`Invalid algorithm: ${alg}`);
  return moves;
};

const KITS: Record<Puzzle, Kit> = {
  '333': cube(3),
  '222': cube(2),
  skewb: {
    parse: parseSkewb,
    apply: (state, alg) => applySkewb(state, typeof alg === 'string' ? must(alg) : alg),
    simplify: simplifySkewb,
    readScramble: parseWca,
    writeScramble: (moves) => formatAlg(toWca(moves)),
    toPlayer: (alg) => formatAlg(toTwizzle(must(alg))),
    isSolved: isSkewbSolved,
  },
};
export const kitOf = (puzzle: Puzzle): Kit => KITS[puzzle];
