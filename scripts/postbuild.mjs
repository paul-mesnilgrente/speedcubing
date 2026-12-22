import { cpSync, mkdirSync } from 'node:fs';
import { LESSONS } from '../src/courses/courses.ts';
import { PAGES } from '../src/routes.ts';

for (const page of [...PAGES, ...LESSONS.map((l) => `learn/${l.id}`)]) {
  mkdirSync(`dist/${page}`, { recursive: true });
  cpSync('dist/index.html', `dist/${page}/index.html`);
}
// GitHub Pages serves this file for every other address.
cpSync('dist/index.html', 'dist/404.html');
