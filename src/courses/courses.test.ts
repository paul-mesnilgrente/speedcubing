import { globSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { getCase, getSet } from '../algs/catalog.ts';
import { apply, faceOf, parseAlg, pieceSize, SLOTS, SOLVED } from '../cube/engine.ts';
import { solves } from '../cube/goals.ts';
import { LEVELS, ROADMAP } from '../lib/coach.ts';
import { demoStart, getLesson, LESSONS, type Block, type Demo } from './courses.ts';
import { solveStep, SUNE } from './method.ts';

type Text = Record<string, Record<string, string | Record<string, string>>>;
const codes = globSync('src/courses/text/*.json').map((f) => f.match(/([\w-]+)\.json$/)![1]!);
const read = (code: string): Text => JSON.parse(readFileSync(`src/courses/text/${code}.json`, 'utf8'));

const FIELDS: Record<Block['kind'], string[]> = {
  text: ['title', 'text'], moves: ['title', 'text'], demo: ['title', 'text'], cases: ['title'], drill: [],
  quiz: ['question', 'a', 'b', 'c', 'why'], link: ['text'],
};
const demos = LESSONS.flatMap((l) => l.blocks.filter((b) => b.kind === 'demo').map((d) => [`${l.id}.${d.id}`, d] as [string, Demo]));
const demoOf = (id: string) => demos.find(([name]) => name === id)![1];

describe.each(codes)('texts in %s', (code) => {
  const text = read(code);
  it('has the words of every lesson, and nothing else', () => {
    expect(Object.keys(text)).toEqual(LESSONS.map((l) => l.id));
    for (const l of LESSONS) {
      const wanted = Object.fromEntries(l.blocks.filter((b) => b.kind !== 'drill').map((b) => [(b as { id: string }).id, [...FIELDS[b.kind]].sort()]));
      const { title, summary, ...blocks } = text[l.id]!;
      expect(title && summary, l.id).toBeTruthy();
      expect(Object.fromEntries(Object.entries(blocks).map(([k, v]) => [k, Object.keys(v).sort()])), l.id).toEqual(wanted);
    }
  });
  it('only writes moves that exist', () => {
    for (const [, moves] of JSON.stringify(text).matchAll(/`([^`]+)`/g)) expect(parseAlg(moves!), moves).toBeTruthy();
  });
  it('has the same moves as English', () => {
    const moves = (t: Text) => Object.fromEntries(Object.entries(t).map(([id, l]) => [id, [...JSON.stringify(l).matchAll(/`([^`]+)`/g)].map((m) => m[1]).sort()]));
    expect(moves(text)).toEqual(moves(read('en')));
  });
});

describe('lessons', () => {
  it('have distinct ids and only point to cases that exist', () => {
    expect(new Set(LESSONS.map((l) => l.id)).size).toBe(LESSONS.length);
    for (const b of LESSONS.flatMap((l) => l.blocks))
      if (b.kind === 'cases') for (const id of b.cases) expect(getSet(b.set)!.cases, id).toContain(getCase(id));
  });
  it('are linked from the stages of the coach', () => {
    for (const s of Object.values(ROADMAP).flat()) expect(getLesson(s.lesson), s.id).toBeDefined();
    for (const [puzzle, levels] of Object.entries(LEVELS))
      for (const l of levels) expect(ROADMAP[puzzle as '333'].map((s) => s.id)).toContain(l.stage);
  });
});

describe('what the lessons say about their examples', () => {
  const whites = [28, 30, 32, 34];
  const at = (sticker: number, id: string) => faceOf(demoStart(demoOf(id)).indexOf(sticker));

  it.each(demos)('%s ends where it should', (id, d) => {
    const end = apply(demoStart(d), d.alg);
    if (id.startsWith('white-cross') && d.after) expect(whites.every((w) => end.indexOf(w) < 9), id).toBe(true);
    else expect(end).toEqual(SOLVED);
  });
  it('shows white where the title says', () => {
    // Sticker 29 is the white of the front right corner.
    for (const lesson of ['white-corners', 'first-layer'])
      expect(['right', 'up', 'front'].map((id) => at(29, `${lesson}.${id}`))).toEqual(['R', 'U', 'F']);
    expect(['side', 'bottom', 'flipped', 'flipped-top'].map((id) => {
      const d = demoOf(`white-cross.${id}`);
      const white = { 'edge-front': 28, 'edge-right': 32, 'edge-left': 30 }[d.show as 'edge-front'];
      const slot = SLOTS[demoStart(d).indexOf(white)]!;
      return `${faceOf(SLOTS.indexOf(slot))}${slot.pos[1]}`;
    })).toEqual(['F0', 'D-1', 'F-1', 'F1']);
  });
  it('shows edges to insert that match the front centre', () => {
    // Stickers 23 and 21: the green of the front right and front left edges.
    expect(demoStart(demoOf('second-layer.to-right'))[19]).toBe(23);
    expect(demoStart(demoOf('second-layer.to-left'))[19]).toBe(21);
  });
  it('shows the yellow edges in the shape that is named', () => {
    const edges = (id: string) => [1, 3, 5, 7].filter((i) => faceOf(demoStart(demoOf(`yellow-cross.${id}`))[i]!) === 'U');
    expect(edges('line')).toEqual([3, 5]);
    expect(edges('angle')).toEqual([1, 3]);
    expect(edges('dot')).toEqual([]);
  });
  it('keeps the good pieces where the lessons say to hold them', () => {
    const edges = demoStart(demoOf('yellow-edges.adjacent'));
    expect([1, 3, 5, 7].filter((i) => edges[i] === i)).toEqual([1, 5]);
    const corners = demoStart(demoOf('corner-place.cycle'));
    expect([0, 2, 6, 8].filter((i) => SLOTS[corners[i]!]!.pos.join() === SLOTS[i]!.pos.join())).toEqual([8]);
  });
  it('shows the last corners as the solution finds them', () => {
    const start = demoStart(demoOf('corner-twist.two'));
    expect(solveStep('corner-twist', start).map((a) => a.times).filter(Boolean)).toEqual([2, 4]);
  });
  it('finishes the yellow face of a 2x2 with the rule it gives, in three Sunes at most', () => {
    const top = [0, 2, 6, 8];
    const up = (s: readonly number[]) => top.filter((i) => faceOf(s[i]!) === 'U').length;
    for (const c of getSet('ortega-oll')!.cases) {
      let s = c.state;
      let n = 0;
      while (up(s) < 4) {
        // The front left corner: its sticker on top, in front, or on the left.
        const look = { 0: 38, 1: 6, 2: 18 }[up(s) as 0 | 1 | 2];
        while (faceOf(s[look]!) !== 'U') s = apply(s, 'U');
        s = apply(s, SUNE);
        n++;
      }
      expect(n, c.id).toBeLessThanOrEqual(3);
    }
  });
  it('says the sledgehammer solves the same pair as the usual insert', () => {
    const pair = getCase('3x3-f2l-1')!.state;
    expect(solves(pair, "U R U' R'", 'f2l') && solves(pair, "R' F R F'", 'f2l')).toBe(true);
  });
  it('names the PLL cases without headlights', () => {
    const sides = [[18, 20], [9, 11], [45, 47], [36, 38]] as const;
    const none = getSet('pll')!.cases.filter((c) => sides.every(([a, b]) => faceOf(c.state[a]!) !== faceOf(c.state[b]!)));
    expect(none.map((c) => c.name[0]).sort().join('')).toBe('ENNVY');
  });
  it('has the numbers of OLL cases it gives', () => {
    const edges = getSet('oll')!.cases.map((c) => [1, 3, 5, 7].filter((i) => pieceSize(i) === 2 && faceOf(c.state[i]!) === 'U').length);
    expect([0, 2, 4].map((n) => edges.filter((e) => e === n).length)).toEqual([8, 42, 7]);
  });
});
