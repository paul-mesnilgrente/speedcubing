# Speedcubing

Free training for the 2x2 and the 3x3: a coach that says what to work on each day, a timer,
the algorithms and statistics. English and French, on computers and phones, and offline.

It is a static site (React, TypeScript, Vite) with no server and no account. Times and progress are
kept in the browser (IndexedDB), with backup files and csTimer import and export.

```
npm install
npm run dev          # http://localhost:5173/speedcubing/
npm test
npm run build        # into dist/
npm run build:guides # the written guides, into dist/guides/
```

A push to `main` tests, builds and publishes to GitHub Pages.

| Folder | What is in it |
| --- | --- |
| `src/cube` | Cube simulation, the check that an algorithm solves a case, and the solvers |
| `src/algs` | The algorithm library. `npm run algs` rebuilds its data |
| `src/lib` | Averages, spaced reviews, daily plan, storage, csTimer files |
| `src/pages`, `src/components` | The interface |
| `src/locales` | One file per language. [How to add one](src/locales/README.md) |
| `guides` | The written guides (Docusaurus), published under `/guides/` |

## Credits

- Scrambles, 3D cube and short 3x3 solutions: [cubing.js](https://js.cubing.net/cubing/) (MPL-2.0)
- 3x3 algorithms: [moishy-cubing](https://github.com/moishy-r/moishy-cubing) (MIT), collected from SpeedCubeDB
- CLL, EG-1 and EG-2 algorithms: computed by `scripts/build-algs.ts`
