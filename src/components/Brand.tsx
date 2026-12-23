import { useRef, type FocusEvent, type PointerEvent } from 'react';
import { Link } from 'react-router';

const SQUARES = ['green', 'yellow', 'yellow', 'yellow', 'yellow', 'orange', 'blue', 'yellow', 'red'];
const CYCLE = ['green', 'orange', 'blue', 'red'];
const FLIPS = 4;
const DURATION = 1300;
const STEP = 100;
const LAST_DELAY = 4 * STEP;

/** The colours a square goes through: its own, the three others of the cycle, then yellow. */
function colours(index: number) {
  const own = SQUARES[index]!;
  const base = own === 'yellow' ? index % 4 : CYCLE.indexOf(own);
  return [own, ...[1, 2, 3].map((n) => CYCLE[(base + n) % 4]!), 'yellow'].map((c) => `var(--sticker-${c})`);
}

/** Each flip closes the square, changes its colour while it is invisible, and opens it again. */
function keyframes(index: number): Keyframe[] {
  const fills = colours(index);
  const frames: Keyframe[] = [];
  for (let flip = 0; flip < FLIPS; flip++) {
    const before = fills[flip]!;
    const after = fills[flip + 1]!;
    frames.push(
      { offset: flip / FLIPS, transform: 'scaleX(1)', fill: before, easing: 'ease-in' },
      { offset: (flip + 0.5) / FLIPS, transform: 'scaleX(0)', fill: before },
      { offset: (flip + 0.5) / FLIPS, transform: 'scaleX(0)', fill: after, easing: 'ease-out' },
    );
  }
  return [...frames, { offset: 1, transform: 'scaleX(1)', fill: fills[FLIPS]! }];
}

/** The logo and name of the site. Hovering it solves the logo; leaving it plays the same thing backwards. */
export function Brand() {
  const logo = useRef<SVGSVGElement>(null);
  const animations = useRef<Animation[]>([]);

  const solve = () => {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    if (!animations.current.length) {
      animations.current = [...logo.current!.children].map((square, i) => {
        const delay = ((i % 3) + Math.floor(i / 3)) * STEP;
        // The end delay gives all squares the same total time, so that the wave also runs backwards.
        const animation = square.animate(keyframes(i), { duration: DURATION, delay, endDelay: LAST_DELAY - delay, fill: 'both' });
        animation.pause();
        return animation;
      });
    }
    for (const animation of animations.current) {
      animation.playbackRate = 1;
      // At the end, play() would start over from the beginning.
      if (Number(animation.currentTime) < DURATION + LAST_DELAY) animation.play();
    }
  };
  const undo = () => {
    for (const animation of animations.current) {
      animation.playbackRate = -2;
      if (Number(animation.currentTime) > 0) animation.play();
    }
  };

  return (
    <Link
      to="/" className="brand"
      // A finger does not hover: a tap would only show a flash of the animation.
      onPointerEnter={(e: PointerEvent) => e.pointerType !== 'touch' && solve()}
      onPointerLeave={undo}
      onFocus={(e: FocusEvent) => e.currentTarget.matches(':focus-visible') && solve()}
      onBlur={undo}
    >
      <svg ref={logo} viewBox="0 0 20 20" width="24" height="24" aria-hidden="true">
        {SQUARES.map((c, i) => (
          <rect key={i} x={(i % 3) * 7} y={Math.floor(i / 3) * 7} width="6" height="6" rx="1.2" fill={`var(--sticker-${c})`} />
        ))}
      </svg>
      <span>Speedcubing</span>
    </Link>
  );
}
