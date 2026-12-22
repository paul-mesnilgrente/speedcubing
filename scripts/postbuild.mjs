import { cpSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { PAGES } from '../src/routes.ts';

for (const page of PAGES) {
  mkdirSync(`dist/${page}`, { recursive: true });
  cpSync('dist/index.html', `dist/${page}/index.html`);
}
// GitHub Pages serves this file for every other address. Old guide links move to their new place.
const redirect = `<script>
  const old = location.pathname.match(/^\\/speedcubing\\/(docs\\/.*|tools\\/?)$/);
  if (old) location.replace('/speedcubing/guides/' + old[1] + location.hash);
</script>`;
const html = readFileSync('dist/index.html', 'utf8');
writeFileSync('dist/404.html', html.replace('<head>', `<head>\n    ${redirect}`));
