# Speedcubing

Free training for the 2x2, the 3x3 and the skewb: lessons from the first solve to advanced methods, a coach that
says what to work on each day, a timer, the algorithms and statistics. English and French, on computers and phones, and offline.

It is a static site (React, TypeScript, Vite) with no server and no account. Times and progress are
kept in the browser (IndexedDB), with backup files and csTimer import and export.

```
npm install
npm run dev          # http://localhost:5173/speedcubing/
npm test
npm run build        # into dist/
npm run e2e          # layout checks of dist/ in Chrome, Firefox and Safari (first: npx playwright install)
```

A push to `main` is tested, then published to GitHub Pages.

Every open pull request can be tried at `https://paul-mesnilgrente.com/speedcubing/pr-<number>/`, a few
minutes after each push. It shows `main` with the pull request merged in, keeps its own times and settings,
and goes away when the pull request is closed. `VITE_PREVIEW=<number> npm run build` makes the same build.
Pull requests from forks have no preview. See `.github/workflows/publish.yml`.

| Folder | What is in it |
| --- | --- |
| `src/cube` | Cube simulation, the check that an algorithm solves a case, and the solvers |
| `src/algs` | The algorithm library. `npm run algs` rebuilds its data |
| `src/courses` | The lessons, their words (`text`), and the beginner methods as rules that solve the practice positions |
| `src/lib` | Averages, spaced reviews, daily plan, storage, csTimer files |
| `src/pages`, `src/components` | The interface |
| `src/locales` | One file per language. [How to add one](src/locales/README.md) |

## Credits

- Scrambles, 3D cube and short 3x3 solutions: [cubing.js](https://js.cubing.net/cubing/) (MPL-2.0)
- Algorithms: [SpeedCubeDB](https://speedcubedb.com/) by Gil Zussman, used with the author's permission. They are not covered by any licence of this repository. Those of the skewb are computed by `scripts/build-skewb.ts`
