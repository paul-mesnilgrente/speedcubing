/**
 * Cuts an algorithm into the groups that a cuber learns and turns in one go, so that it can be read
 * as a few words instead of letters. The notation follows guides that mark each kind of group:
 * grey rotation, (set-up), [basic move], and bold for what has to be learnt move by move.
 */
import { formatMove, parseAlg, type Move } from './engine.ts';
import { parseSkewb } from './skewb.ts';

export type BasicName =
  | 'sexy' | 'sexyInverse' | 'sledgehammer' | 'hedgeslammer' | 'sune' | 'antisune' | 'down' | 'downInverse' | 'insert';
export interface Basic {
  name: BasicName;
  /** The same gesture with the left hand. */
  left?: boolean;
  /** The same gesture towards the back of the cube. */
  back?: boolean;
}
export type Group = { moves: string[] } & (
  /** Turns of the whole cube, and turns of the top layer around the algorithm. */
  | { kind: 'rotation' | 'top' }
  | { kind: 'setup' }
  | ({ kind: 'basic' } & Basic)
  | { kind: 'custom' }
);

/** Mirrors swap the two sides of the cube and the direction of every turn. */
const mirror = (alg: string, faces: Record<string, string>) =>
  parseAlg(alg)!.map((m) => formatMove({ family: faces[m.family] ?? m.family, amount: (4 - m.amount) as Move['amount'] })).join(' ');
const outerWide = (alg: string) => {
  const sides = [...alg.matchAll(/[RL]/g)].map((m) => m.index);
  const ends = alg.length > 12 ? [sides[0], sides.at(-1)] : [sides[0]];
  return [...alg].map((c, i) => (ends.includes(i) ? c.toLowerCase() : c)).join('');
};
const LEFT = { R: 'L', r: 'l' };

const BASICS = new Map<string, Basic>();
const add = (name: BasicName, alg: string, sides: { back?: boolean; wide?: boolean } = {}) => {
  const versions: [string, Basic][] = [[alg, { name }]];
  if (sides.back) versions.push([mirror(alg, {}), { name, back: true }]);
  for (const [text, basic] of versions) {
    for (const [t, b] of [[text, basic], [mirror(text, LEFT), { ...basic, left: true }]] as [string, Basic][]) {
      BASICS.set(t, b);
      // With two layers for the whole of it, or only for its first and last turn of the side.
      if (sides.wide) BASICS.set(t.replace(/[RL]/g, (c) => c.toLowerCase()), b).set(outerWide(t), b);
    }
  }
};
add('sexy', "R U R' U'", { back: true, wide: true });
add('sexyInverse', "U R U' R'", { back: true, wide: true });
add('sune', "R U R' U R U2 R'", { back: true, wide: true });
add('antisune', "R U2 R' U' R U' R'", { back: true, wide: true });
add('sledgehammer', "R' F R F'", { wide: true });
add('hedgeslammer', "F R' F' R");
add('down', "R' D' R D");
add('downInverse', "D' R' D R");

const undoes = (a: Move, b: Move) => a.family === b.family && a.amount !== 2 && a.amount + b.amount === 4;
const isRotation = (m: Move) => 'xyz'.includes(m.family);

/** Three moves such as R U R': a layer comes up, the top turns, and the layer goes back. */
function isInsert(moves: Move[], pair: boolean): boolean {
  const [a, b, c] = moves as [Move, Move, Move];
  if (moves.length !== 3 || !undoes(a, c) || !'RLFBrlfb'.includes(a.family)) return false;
  return b.family === 'U' || (pair && a.family === 'f' && 'RL'.includes(b.family));
}

interface Cut {
  cost: number;
  groups: Group[];
}

/** The cheapest way to cut the moves: few groups, and as little as possible to learn move by move. */
function cut(moves: Move[], pair: boolean): Group[] {
  const names = moves.map(formatMove);
  const best = new Map<string, Cut>();

  function basic(from: number, to: number): Cut | null {
    const named = BASICS.get(names.slice(from, to).join(' '));
    // While pairing, what counts is the insert at the end: a sexy move is cut as an insert and the next turn of the top.
    if (named && (!pair || named.name === 'sledgehammer' || named.name === 'hedgeslammer'))
      return { cost: named.back ? 2 : 1, groups: [{ kind: 'basic', ...named, moves: names.slice(from, to) }] };
    // When two cuts are as good, R U R' is easier to spot than R' U R.
    const usual = "R L' r l'".split(' ').includes(names[from]!);
    if (isInsert(moves.slice(from, to), pair)) return { cost: usual ? 2 : 2.05, groups: [{ kind: 'basic', name: 'insert', moves: names.slice(from, to) }] };
    // The turn that brings the top to the right place belongs to what follows.
    if (to - from > 3 && (pair ? 'Uudy' : 'U').includes(moves[from]!.family)) {
      const rest = basic(from + 1, to);
      const [group] = rest?.groups ?? [];
      if (group?.kind === 'basic' && (pair || group.name === 'insert'))
        return { cost: rest!.cost - 0.1, groups: [{ ...group, moves: [names[from]!, ...group.moves] }] };
    }
    return null;
  }

  /** A move, then basic moves only, then the first move undone. */
  function wrapped(from: number, to: number): Cut | null {
    const [first, last] = [moves[from]!, moves[to - 1]!];
    if (to - from < 5 || isRotation(first) || first.family === 'U' || !undoes(first, last)) return null;
    if (names.slice(from + 1, to - 1).some((m) => m.startsWith(first.family))) return null;
    // Inside a set-up for a pair, any basic move counts.
    const inside = pair ? { cost: 1, groups: cut(moves.slice(from + 1, to - 1), false) } : range(from + 1, to - 1);
    if (inside.groups.some((g) => g.kind === 'custom')) return null;
    if (pair) return { cost: 2, groups: [{ kind: 'setup', moves: names.slice(from, to) }] };
    const [open, close] = [inside.groups[0]!, inside.groups.at(-1)!];
    if (open.kind === 'setup' && close.kind === 'setup' && inside.groups.filter((g) => g.kind === 'setup').length === 2) {
      const middle = inside.groups.slice(1, -1);
      return {
        cost: inside.cost + 0.5,
        groups: [{ kind: 'setup', moves: [names[from]!, ...open.moves] }, ...middle, { kind: 'setup', moves: [...close.moves, names[to - 1]!] }],
      };
    }
    return {
      cost: inside.cost + 0.5,
      groups: [{ kind: 'setup', moves: [names[from]!] }, ...inside.groups, { kind: 'setup', moves: [names[to - 1]!] }],
    };
  }

  function range(from: number, to: number): Cut {
    if (from === to) return { cost: 0, groups: [] };
    const key = `${from}-${to}`;
    const known = best.get(key);
    if (known) return known;
    let found: Cut | null = null;
    for (let end = from + 1; end <= to; end++) {
      const pieces = [basic(from, end), wrapped(from, end), { cost: 2 + end - from, groups: [{ kind: 'custom' as const, moves: names.slice(from, end) }] }];
      const rest = range(end, to);
      for (const piece of pieces) {
        if (!piece) continue;
        if (piece.groups[0]!.kind === 'custom' && rest.groups[0]?.kind === 'custom') continue;
        const cost = piece.cost + rest.cost;
        if (!found || cost < found.cost) found = { cost, groups: [...piece.groups, ...rest.groups] };
      }
    }
    best.set(key, found!);
    return found!;
  }
  // A turn of the top alone between two groups is not something to memorise.
  return range(0, moves.length).groups.map((g) => (g.kind === 'custom' && /^U[2']?$/.test(g.moves.join(' ')) ? { ...g, kind: 'top' } : g));
}

/** Names the parts of an F2L algorithm: what sets the pair up, then the insert. */
function readPair(groups: Group[]): Group[] {
  const last = groups.at(-1);
  const before = groups.slice(0, -1);
  const custom = (...list: Group[]): Group[] => (list.length ? [{ kind: 'custom', moves: list.flatMap((g) => g.moves) }] : []);
  const plain = before.every((g) => g.kind !== 'custom');
  const setups = before.map((g): Group => (g.kind === 'top' ? g : { kind: 'setup', moves: g.moves }));
  if (last?.kind === 'basic') {
    if (plain) return [...setups, last];
    // One or two turns that go with the insert are not a step of their own.
    const [first] = custom(...before);
    return first!.moves.length < 3 ? custom(...groups) : [first!, last];
  }
  return plain && last?.kind === 'setup' ? [...setups, ...custom(last)] : custom(...groups);
}

/**
 * The groups of an algorithm, or null when it cannot be read. With `pair`, the algorithm inserts an F2L
 * pair: the last insert is the basic move, and the ones before it set the pair up.
 */
export function groupAlg(alg: string, pair = false): Group[] | null {
  const moves = parseAlg(alg);
  if (!moves) return null;
  const isTop = (m: Move) => m.family === 'U';
  const as = (kind: 'rotation' | 'top') => (m: Move): Group => ({ kind, moves: [formatMove(m)] });
  /** Splits off the moves at both ends that pass the test. */
  const trim = (list: Move[], test: (m: Move) => boolean) => {
    const start = list.findIndex((m) => !test(m));
    const end = list.findLastIndex((m) => !test(m)) + 1;
    return start < 0 ? [list, [], []] : [list.slice(0, start), list.slice(start, end), list.slice(end)];
  };
  const [turned, held, turnedBack] = trim(moves, isRotation) as [Move[], Move[], Move[]];
  let groups: Group[];
  if (pair) {
    // The first turns of the top line the pair up, and do not belong to an insert.
    const [first, middle, last] = trim(held, isTop) as [Move[], Move[], Move[]];
    groups = [...first.map(as('top')), ...readPair(cut(middle, true)), ...last.map(as('top'))];
  } else {
    groups = cut(held, false).flatMap((g, i, all): Group[] => {
      if (g.kind !== 'custom') return [g];
      const [first, middle, last] = trim(parseAlg(g.moves.join(' '))!, (m) => isTop(m)) as [Move[], Move[], Move[]];
      // Only a turn at the very start or end of the algorithm lines up the top.
      const [start, end] = [i === 0 ? first : [], i === all.length - 1 ? last : []];
      const rest = g.moves.slice(start.length, g.moves.length - end.length);
      return [...start.map(as('top')), ...(middle.length ? [{ kind: 'custom' as const, moves: rest }] : []), ...end.map(as('top'))];
    });
  }
  return [...turned.map(as('rotation')), ...groups, ...turnedBack.map(as('rotation'))];
}

const SKEWB_BASICS: Record<string, Basic> = {
  "R' F R F'": { name: 'sledgehammer' }, "F' L F L'": { name: 'sledgehammer', left: true },
  "F R' F' R": { name: 'hedgeslammer' }, "L F' L' F": { name: 'hedgeslammer', left: true },
  // The same gestures with one corner above the other.
  "r' R r R'": { name: 'sledgehammer' }, "R' r R r'": { name: 'sledgehammer' },
  "R r' R' r": { name: 'hedgeslammer' }, "r R' r' R": { name: 'hedgeslammer' },
};
/** The groups of a skewb algorithm. Its two basic moves are most of it, and nothing else is as common. */
export function groupSkewb(alg: string): Group[] | null {
  const moves = parseSkewb(alg)?.map(formatMove);
  if (!moves) return null;
  const groups: Group[] = [];
  for (let i = 0; i < moves.length; ) {
    const four = moves.slice(i, i + 4);
    const basic = SKEWB_BASICS[four.join(' ')];
    const last = groups.at(-1);
    if (basic) groups.push({ kind: 'basic', ...basic, moves: four });
    else if ('xyz'.includes(moves[i]![0]!)) groups.push({ kind: 'rotation', moves: [moves[i]!] });
    else if (last?.kind === 'custom') last.moves.push(moves[i]!);
    else groups.push({ kind: 'custom', moves: [moves[i]!] });
    i += basic ? 4 : 1;
  }
  return groups;
}
