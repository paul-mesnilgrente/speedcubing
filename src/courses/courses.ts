import type { Puzzle, SetId } from '../algs/catalog.ts';
import { faceOf, invert, SLOTS, SOLVED, type State } from '../cube/engine.ts';
import { kitOf } from '../cube/kit.ts';
import { CORNER_CYCLE, CORNER_SWAP, EDGE_LEFT, EDGE_RIGHT, LINE, SUNE, TRIGGER, TWIST, type StepId } from './method.ts';

/**
 * The lessons, without their words: those are in src/courses/text, one file per language, under
 * the id of the lesson and the id of the block.
 */
export type Block =
  | { kind: 'text'; id: string }
  /** Buttons that each play one move. */
  | { kind: 'moves'; id: string; moves: string[] }
  | ({ kind: 'demo' } & Demo)
  /** Cases of the algorithm library. */
  | { kind: 'cases'; id: string; set: SetId; cases: string[] }
  /** Positions to practise one step on. */
  | { kind: 'drill'; step: StepId }
  | { kind: 'quiz'; id: string; right: 'a' | 'b' | 'c' }
  | { kind: 'link'; id: string; to: string };

/** A position and the moves that take it to a solved cube, or to `after` done on a solved cube. */
export interface Demo {
  id: string;
  alg: string;
  after?: string;
  show: Show;
  view?: 'corner' | 'top';
}

export type Level = 'beginner' | 'intermediate' | 'advanced';
export const COURSE_LEVELS: Level[] = ['beginner', 'intermediate', 'advanced'];
export interface Lesson {
  id: string;
  puzzle: Puzzle;
  level: Level;
  blocks: Block[];
}

/** How much of a piece to show: all of it, only its yellow or white sticker, or nothing. */
export type Shown = 'all' | 'main' | 'off';
/** Which pieces a picture shows, by the place where they belong, such as "UF" or "DFR". */
const SHOWS = {
  all: () => 'all',
  cross: (p) => (p.length === 1 || /^D.$/.test(p) ? 'all' : 'off'),
  'edge-front': (p) => (p.length === 1 || p === 'DF' ? 'all' : 'off'),
  'edge-right': (p) => (p.length === 1 || p === 'DR' ? 'all' : 'off'),
  'edge-left': (p) => (p.length === 1 || p === 'DL' ? 'all' : 'off'),
  corner: (p) => (p.length === 1 || /^D.$/.test(p) || p === 'DFR' ? 'all' : 'off'),
  'edge-fr': (p) => (p[0] === 'D' || p.length === 1 || p === 'FR' ? 'all' : 'off'),
  'edge-fl': (p) => (p[0] === 'D' || p.length === 1 || p === 'FL' ? 'all' : 'off'),
  'low-layers': (p) => (p[0] === 'U' && p.length > 1 ? 'off' : 'all'),
  'yellow-edges': (p) => (p[0] !== 'U' || p.length === 1 ? 'all' : p.length === 2 ? 'main' : 'off'),
  'top-edges': (p) => (p.length === 3 && p[0] === 'U' ? 'main' : 'all'),
  'yellow-face': (p) => (p[0] === 'U' && p.length > 1 ? 'main' : 'all'),
  'low-corners': (p) => (p[0] === 'U' ? 'off' : 'all'),
  'skewb-layer': (p) => (p[0] === 'D' ? 'all' : 'off'),
  'one-corner': (p) => (p[0] === 'U' || p[1] === 'B' ? 'off' : 'all'),
} satisfies Record<string, (piece: string) => Shown>;
export type Show = keyof typeof SHOWS;

const pieceName = (sticker: number) => {
  const pos = SLOTS[sticker]!.pos.join();
  const faces = SOLVED.filter((i) => SLOTS[i]!.pos.join() === pos).map(faceOf);
  return ['U', 'D', 'F', 'B', 'R', 'L'].filter((f) => (faces as string[]).includes(f)).join('');
};
const PIECE_NAMES = SOLVED.map(pieceName);
export const shownPiece = (show: Show, piece: string): Shown => SHOWS[show](piece);
/** Whether to show the colour of this sticker. */
export const showsSticker = (show: Show, sticker: number): boolean => {
  const shown = shownPiece(show, PIECE_NAMES[sticker]!);
  return shown === 'all' || (shown === 'main' && 'UD'.includes(faceOf(sticker)));
};

export function demoStart(d: Pick<Demo, 'alg' | 'after'>, puzzle: Puzzle): State {
  const { apply, parse } = kitOf(puzzle);
  return apply(apply(SOLVED, d.after ?? ''), invert(parse(d.alg)!));
}

const text = (id: string): Block => ({ kind: 'text', id });
const demo = (id: string, alg: string, show: Show, more: Partial<Demo> = {}): Block => ({ kind: 'demo', id, alg, show, ...more });
const cases = (id: string, set: SetId, prefix: string, names: (string | number)[]): Block =>
  ({ kind: 'cases', id, set, cases: names.map((n) => `${prefix}-${n}`) });
const drill = (step: StepId): Block => ({ kind: 'drill', step });
const quiz = (id: string, right: 'a' | 'b' | 'c'): Block => ({ kind: 'quiz', id, right });
const link = (id: string, to: string): Block => ({ kind: 'link', id, to });
const SLEDGEHAMMER = "R' F R F'";
const repeat = (alg: string, n: number) => Array(n).fill(alg).join(' ');

/** All four white edges around the yellow centre. */
const DAISY = 'F2 R2 B2 L2';

const lessons = (puzzle: Puzzle, level: Level, list: Record<string, Block[]>): Lesson[] =>
  Object.entries(list).map(([id, blocks]) => ({ id, puzzle, level, blocks }));

export const LESSONS: Lesson[] = [
  ...lessons('333', 'beginner', {
    'the-cube': [text('pieces'), text('colours'), text('layers'), quiz('check', 'b'), text('plan')],
    moves: [
      text('letters'), { kind: 'moves', id: 'try', moves: ['R', "R'", 'R2', 'U', "U'", 'L', "L'", 'F', "F'", 'D', 'B', 'y'] },
      text('hold'), demo('trigger', TRIGGER, 'all'), text('signs'), quiz('check', 'c'),
    ],
    'white-cross': [
      text('daisy'),
      demo('side', 'R', 'edge-right', { after: DAISY }), demo('bottom', 'F2', 'edge-front', { after: DAISY }),
      demo('flipped', "F L'", 'edge-left', { after: DAISY }), demo('flipped-top', 'F R', 'edge-right', { after: DAISY }),
      text('make-room'), demo('down', 'F2', 'cross'), text('finish'), quiz('check', 'b'),
    ],
    'white-corners': [
      text('place'), demo('right', TRIGGER, 'corner'), demo('up', repeat(TRIGGER, 3), 'corner'), demo('front', repeat(TRIGGER, 5), 'corner'),
      text('stuck'), text('result'), drill('corners'), quiz('check', 'a'),
    ],
    'second-layer': [
      text('find'), demo('to-right', EDGE_RIGHT, 'edge-fr'), demo('to-left', EDGE_LEFT, 'edge-fl'),
      text('stuck'), drill('middle'), quiz('check', 'c'),
    ],
    'yellow-cross': [
      text('look'), demo('line', LINE, 'yellow-edges', { view: 'top' }), demo('angle', repeat(LINE, 2), 'yellow-edges', { view: 'top' }),
      demo('dot', `${LINE} U2 ${repeat(LINE, 2)}`, 'yellow-edges', { view: 'top' }), drill('yellow-cross'), quiz('check', 'b'),
    ],
    'yellow-edges': [
      text('match'), demo('adjacent', `${SUNE} U`, 'top-edges', { view: 'top' }), text('opposite'), drill('yellow-edges'),
    ],
    'corner-place': [
      text('look'), demo('cycle', CORNER_CYCLE, 'all'), text('none'), drill('corner-place'), quiz('check', 'a'),
    ],
    'corner-twist': [
      text('rule'), demo('two', `${repeat(TWIST, 2)} U ${repeat(TWIST, 4)} U'`, 'all'), text('trap'),
      drill('corner-twist'), text('done'), link('timer', '/timer'),
    ],
  }),
  ...lessons('333', 'intermediate', {
    reading: [
      text('why'), text('signs'), demo('basic', TRIGGER, 'all'), demo('sledgehammer', SLEDGEHAMMER, 'all'), demo('insert', "R U R'", 'low-layers'),
      demo('pair', "U' R U R' U2 R U' R'", 'low-layers'), demo('around', LINE, 'all'), demo('custom', "R U R' U' M' U R U' r'", 'all'),
      text('learn'), quiz('check', 'b'), link('train', '/algs'),
    ],
    turning: [
      text('grip'), demo('trigger', TRIGGER, 'all'), text('slow'), demo('sune', SUNE, 'yellow-face', { view: 'top' }), text('cube'), quiz('check', 'b'),
    ],
    'better-cross': [
      text('bottom'), text('order'), demo('direct', 'F', 'cross'), demo('shift', "D R' D'", 'cross'), text('plan'), quiz('check', 'a'), link('timer', '/timer'),
    ],
    'first-pairs': [
      text('idea'), cases('basic', 'f2l', '3x3-f2l', [4, 3, 1, 2]), text('read'), text('slots'), quiz('check', 'c'), link('train', '/algs/f2l'),
    ],
    'any-pair': [
      text('steps'), demo('different', "U' R U R' U R U R'", 'low-layers'), demo('same', "U' R U R' U2 R U' R'", 'low-layers'),
      demo('white-up', "R U2 R' U' R U R'", 'low-layers'), text('stuck'),
      cases('stuck-cases', 'f2l', '3x3-f2l', [30, 33]), text('tips'), link('train', '/algs/f2l'),
    ],
    'two-look-oll': [
      text('idea'), cases('edges', 'oll2', '3x3-eoll', ['line', 'l-shape', 'dot']), text('corners'),
      cases('two-first', 'oll2', '3x3-oll', [27, 26]), cases('five', 'oll2', '3x3-oll', [21, 22, 23, 24, 25]), text('count'), quiz('check', 'b'), link('train', '/algs/oll2'),
    ],
    'two-look-pll': [
      text('idea'), cases('corners', 'pll2', '3x3-cpll', ['adjacent', 'diagonal']), text('edges'),
      cases('edge-cases', 'pll2', '3x3-pll', ['ua', 'ub', 'h', 'z']), quiz('check', 'c'), link('train', '/algs/pll2'),
    ],
  }),
  ...lessons('333', 'advanced', {
    'better-pairs': [
      text('turns'), demo('front', "F' U' F", 'low-layers'), text('back'), text('sledge'), demo('sledgehammer', "R' F R F'", 'low-layers'), text('order'), quiz('check', 'a'), link('train', '/algs/f2l'),
    ],
    'look-ahead': [text('pause'), text('slow'), text('where'), text('cross-to-pair'), quiz('check', 'b'), link('timer', '/timer')],
    'full-pll': [
      text('why'), text('signs'), cases('bars', 'pll', '3x3-pll', ['ja', 'jb', 'f', 't']), cases('no-lights', 'pll', '3x3-pll', ['y', 'v', 'na', 'e']),
      text('order'), text('auf'), quiz('check', 'c'), link('train', '/algs/pll'),
    ],
    'full-oll': [text('when'), text('groups'), cases('triggers', 'oll', '3x3-oll', [45, 44, 33, 37]), text('learn'), quiz('check', 'b'), link('train', '/algs/oll')],
    beyond: [text('practice'), text('sets'), text('analyse'), text('level'), link('stats', '/stats')],
  }),
  ...lessons('222', 'beginner', {
    'the-2x2': [text('pieces'), text('moves'), { kind: 'moves', id: 'try', moves: ['R', "R'", 'R2', 'U', "U'", 'F', "F'", 'L', 'y'] }, text('signs'), quiz('check', 'a')],
    'first-layer': [
      text('start'), demo('right', TRIGGER, 'one-corner'), demo('up', repeat(TRIGGER, 3), 'one-corner'), demo('front', repeat(TRIGGER, 5), 'one-corner'),
      text('match'), text('stuck'), drill('2x2-layer'), quiz('check', 'c'),
    ],
    'yellow-face': [text('sune'), demo('one', SUNE, 'yellow-face', { view: 'top' }), text('rule'), drill('2x2-orient'), quiz('check', 'b')],
    'last-corners': [text('lights'), demo('swap', CORNER_SWAP, 'all', { view: 'top' }), text('none'), drill('2x2-permute'), text('done'), link('timer', '/timer')],
  }),
  ...lessons('222', 'intermediate', {
    'reading-2x2': [
      text('why'), text('signs'), demo('basic', TRIGGER, 'all'), demo('sledgehammer', SLEDGEHAMMER, 'all'), demo('insert', "R U R'", 'all'),
      demo('around', LINE, 'all'), demo('custom', "F' R U R' U' R' F R", 'all'),
      text('learn'), quiz('check', 'b'), link('train', '/algs'),
    ],
    'one-face': [text('idea'), text('build'), text('plan'), quiz('check', 'b')],
    'ortega-oll': [text('idea'), cases('all', 'ortega-oll', '2x2-oll', ['sune', 'antisune', 'u', 't', 'l', 'pi', 'h']), text('tips'), link('train', '/algs/ortega-oll')],
    'ortega-pbl': [
      text('idea'), cases('all', 'ortega-pbl', '2x2-pbl', ['adjacent-solved', 'diagonal-solved', 'adjacent-adjacent', 'diagonal-diagonal', 'adjacent-diagonal']),
      text('bars'), quiz('check', 'a'), link('train', '/algs/ortega-pbl'),
    ],
  }),
  ...lessons('222', 'advanced', {
    cll: [text('idea'), text('read'), text('order'), quiz('check', 'c'), link('train', '/algs/cll')],
    eg: [text('idea'), text('odds'), text('learn'), link('train', '/algs/eg1')],
    inspection: [text('layer'), text('predict'), text('practice'), link('timer', '/timer')],
  }),
  ...lessons('skewb', 'beginner', {
    'the-skewb': [text('pieces'), text('turns'), text('centres'), quiz('check', 'b'), text('plan')],
    'skewb-moves': [
      text('hold'), text('letters'), { kind: 'moves', id: 'try', moves: ['F', "F'", 'R', "R'", 'L', "L'", 'B', "B'", 'y', 'x', 'z'] },
      demo('sledgehammer', SLEDGEHAMMER, 'all'), demo('hedgeslammer', "F R' F' R", 'all'), text('signs'), text('scrambles'), quiz('check', 'a'),
    ],
    'skewb-layer': [
      text('idea'), text('start'), text('last'), demo('right', "R' F R", 'skewb-layer'), demo('left', "L F' L'", 'skewb-layer'),
      demo('top', "F R' F R", 'skewb-layer'), demo('hidden', "F'", 'skewb-layer'), text('stuck'), quiz('check', 'c'),
    ],
    'skewb-corners': [text('look'), cases('cases', 'skewb-top', 'skewb-corners', ['pi', 'two']), text('angle'), quiz('check', 'b'), link('train', '/train?set=skewb-top&pick=all')],
    'skewb-centres': [
      text('idea'), cases('top', 'skewb-top', 'skewb-face', ['centre']), text('place'),
      cases('sides', 'skewb-sides', 'skewb-solved', ['cycle-cw', 'cycle-ccw', 'neighbours', 'opposite']), text('tip'), quiz('check', 'a'), text('done'), link('timer', '/timer'),
    ],
  }),
  ...lessons('skewb', 'intermediate', {
    'skewb-face': [
      text('idea'), cases('easy', 'skewb-face', 'skewb-face', ['pi-1', 'pi-4', 'two-1', 'two-2', 'two-4', 'two-5']), text('learn'), quiz('check', 'a'), link('train', '/algs/skewb-face'),
    ],
  }),
  ...lessons('skewb', 'advanced', {
    'skewb-all-centres': [text('idea'), text('read'), text('order'), quiz('check', 'c'), link('train', '/algs/skewb-centres')],
    'skewb-beyond': [text('layer'), text('colour'), text('gesture'), text('next'), link('advanced', '/algs/skewb-advanced'), link('cube', '/cube')],
  }),
];

export const getLesson = (id: string | undefined) => LESSONS.find((l) => l.id === id);
export const lessonsOf = (puzzle: Puzzle) => LESSONS.filter((l) => l.puzzle === puzzle);
export const nextLesson = (puzzle: Puzzle, done: string[], level?: Level) =>
  lessonsOf(puzzle).find((l) => !done.includes(l.id) && (!level || l.level === level));
