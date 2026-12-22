import { cpSync, mkdirSync } from 'node:fs';
import { SETS } from '../src/algs/catalog.ts';
import { LESSONS } from '../src/courses/courses.ts';
import { PAGES } from '../src/routes.ts';

const pages = [
  ...PAGES,
  ...LESSONS.map((l) => `learn/${l.id}`),
  ...SETS.flatMap((s) => [`algs/${s.id}`, ...s.cases.map((c) => `algs/${s.id}/${c.id}`)]),
];
for (const page of pages) {
  mkdirSync(`dist/${page}`, { recursive: true });
  cpSync('dist/index.html', `dist/${page}/index.html`);
}
// GitHub Pages serves this file for every other address. It ignores the 404.html of the previews, which
// is why each page above has a file of its own.
cpSync('dist/index.html', 'dist/404.html');
