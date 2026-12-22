import { apply, faceOf, ORIENTATIONS, SOLVED, type Face, type State } from './engine.ts';

/** Colours of the cross, named after the face they are on while scrambling (white on top, green in front). */
export const COLOURS: Record<string, { face: Face; rotation: string }> = {
  white: { face: 'U', rotation: 'z2' },
  yellow: { face: 'D', rotation: '' },
  green: { face: 'F', rotation: "x'" },
  blue: { face: 'B', rotation: 'x' },
  red: { face: 'R', rotation: 'z' },
  orange: { face: 'L', rotation: "z'" },
};
export type Colour = 'white' | 'yellow' | 'green' | 'blue' | 'red' | 'orange';
export const COLOUR_NAMES = Object.keys(COLOURS) as Colour[];
export const colourOf = (face: Face) => COLOUR_NAMES.find((c) => COLOURS[c]!.face === face)!;

/** Colour in front once the cube is turned with the cross colour at the bottom. */
export const frontColour = (cross: Colour): Colour =>
  colourOf(faceOf(apply(SOLVED, COLOURS[cross]!.rotation)[22]!));

const frames = new Map(
  ORIENTATIONS.map((o) => {
    const held = apply(SOLVED, o);
    return [[4, 13, 22].map((c) => held[c]).join(), SOLVED.map((id) => held.indexOf(id))];
  }),
);

/**
 * The same cube with its stickers renamed after the way it is held: the centre in front becomes
 * the F centre, and so on. The stickers do not move, unlike with `normalise`.
 */
export function asHeld(state: State): State {
  const names = frames.get([4, 13, 22].map((c) => state[c]).join());
  if (!names) throw new Error('Centres are not in a reachable position');
  return state.map((id) => names[id]!);
}

/** The state after a scramble, held with the cross colour at the bottom. */
export const heldAfter = (scramble: string, cross: Colour): State =>
  asHeld(apply(apply(SOLVED, scramble), COLOURS[cross]!.rotation));
