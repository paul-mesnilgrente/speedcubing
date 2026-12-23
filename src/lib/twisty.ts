import type { TwistyPlayer, TwistyPlayerConfig } from 'cubing/twisty';
import type { Puzzle } from '../algs/catalog.ts';

/** The usual view of the cube, a little from above and from the right. */
const VIEW = { latitude: 32, longitude: 28 };
/** A skewb is held with a corner at the front, as its algorithms are read. */
const SKEWB_VIEW = { latitude: 35, longitude: 45 };
export const viewOf = (puzzle: Puzzle) => (puzzle === 'skewb' ? SKEWB_VIEW : VIEW);
const PUZZLES = { '333': '3x3x3', '222': '2x2x2', skewb: 'skewb' } as const;

/**
 * The controls of cubing.js are black on a grey block, which looks wrong on our panels. They live in
 * closed shadow roots, so our rules are added next to the ones each control loads for itself.
 */
const STYLES: Record<string, string> = {
  'twisty-player': 'twisty-scrubber { background: none !important; }',
  'twisty-scrubber': '.wrapper { background: none !important; backdrop-filter: none !important; } input { accent-color: var(--ao5); }',
  'twisty-button': `
    :host { filter: var(--player-icons); }
    button { background-color: transparent !important; box-shadow: none !important; }
    button:enabled:hover { opacity: 0.6; }`,
};
type Control = { addCSS: (sheet: CSSStyleSheet) => void };

let ready: Promise<typeof TwistyPlayer> | undefined;
function load(): Promise<typeof TwistyPlayer> {
  ready ??= import('cubing/twisty').then((twisty) => {
    for (const [tag, css] of Object.entries(STYLES)) {
      const control = customElements.get(tag)?.prototype as Control | undefined;
      if (!control?.addCSS) continue;
      const sheet = new CSSStyleSheet();
      sheet.replaceSync(css);
      const { addCSS } = control;
      control.addCSS = function (this: Control, own) {
        addCSS.call(this, own);
        addCSS.call(this, sheet);
      };
    }
    return twisty.TwistyPlayer;
  });
  // Lets a failed download be tried again.
  ready.catch(() => (ready = undefined));
  return ready;
}

/** A 3D cube with the look shared by the whole site. */
export async function createPlayer(puzzle: Puzzle, config: TwistyPlayerConfig = {}): Promise<TwistyPlayer> {
  const Player = await load();
  return new Player({
    puzzle: PUZZLES[puzzle],
    background: 'none',
    hintFacelets: 'none',
    controlPanel: 'bottom-row',
    viewerLink: 'none',
    tempoScale: 1.5,
    cameraLatitude: viewOf(puzzle).latitude,
    cameraLongitude: viewOf(puzzle).longitude,
    ...config,
  });
}
