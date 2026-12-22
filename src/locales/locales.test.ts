import { globSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { SETS } from '../algs/catalog.ts';
import { LEVELS, ROADMAP } from '../lib/coach.ts';

type Tree = { [key: string]: string | Tree };
const PLURAL = /_(zero|one|two|few|many|other)$/;
const flatten = (tree: Tree, prefix = ''): [string, string][] =>
  Object.entries(tree).flatMap(([k, v]) => (typeof v === 'string' ? [[prefix + k, v] as [string, string]] : flatten(v, `${prefix}${k}.`)));
const read = (code: string) => new Map(flatten(JSON.parse(readFileSync(`src/locales/${code}.json`, 'utf8'))));
const keys = (m: Map<string, string>) => new Set([...m.keys()].map((k) => k.replace(PLURAL, '')));
const variables = (s: string) => new Set(s.match(/{{\w+}}/g) ?? []);

const en = read('en');
const codes = globSync('src/locales/*.json').map((f) => f.match(/([\w-]+)\.json$/)![1]!);

describe.each(codes)('%s', (code) => {
  const other = read(code);
  it('has the same keys as English', () => {
    expect([...keys(other)].sort()).toEqual([...keys(en)].sort());
  });
  it('has every plural form its language needs', () => {
    const forms = new Intl.PluralRules(code).resolvedOptions().pluralCategories.filter((f) => ['one', 'few', 'other'].includes(f));
    const bases = new Set([...en.keys()].filter((k) => PLURAL.test(k)).map((k) => k.replace(PLURAL, '')));
    for (const base of bases) for (const f of forms) expect(other.has(`${base}_${f}`), `${base}_${f}`).toBe(true);
  });
  it('uses only variables that exist', () => {
    for (const [k, v] of other) {
      const base = k.replace(PLURAL, '');
      const known = variables([en.get(k), en.get(`${base}_other`)].join(' '));
      for (const name of variables(v)) expect(known.has(name), `${k}: ${name}`).toBe(true);
    }
  });
});

it('has a text for every key used in the code', () => {
  const known = keys(en);
  const used = new Set<string>();
  for (const file of globSync('src/**/*.tsx'))
    for (const m of readFileSync(file, 'utf8').matchAll(/'([a-z][A-Za-z]*(?:\.[\w-]+)+)'/g))
      if ([...en.keys()].some((k) => k.startsWith(`${m[1]!.split('.')[0]}.`))) used.add(m[1]!);
  expect(used.size).toBeGreaterThan(100);
  expect([...used].filter((k) => !known.has(k))).toEqual([]);
});

it('names every set, group, stage and level', () => {
  const known = keys(en);
  const wanted = [
    ...SETS.flatMap((s) => [`sets.${s.id}.title`, `sets.${s.id}.short`, `sets.${s.id}.text`, ...s.cases.map((c) => `groups.${c.group}`), ...s.cases.map((c) => `recognise.${c.goal}`)]),
    ...SETS.flatMap((s) => s.cases).filter((c) => /^[a-z]/.test(c.name)).map((c) => `caseNames.${c.name.replace(/ \d+$/, '')}`),
    ...Object.values(ROADMAP).flat().flatMap((s) => [`stages.${s.id}.title`, `stages.${s.id}.text`]),
    ...Object.entries(LEVELS).flatMap(([p, levels]) => levels.flatMap((l) => [`levels.${p}.${l.id}.title`, `levels.${p}.${l.id}.text`])),
  ];
  expect([...new Set(wanted)].filter((k) => !known.has(k))).toEqual([]);
});
