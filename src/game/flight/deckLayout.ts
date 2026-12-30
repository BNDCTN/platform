/**
 * The carrier in meters, in the world's axes: the bow points +X (the takeoff
 * direction), starboard is +Z, the runway centerline is z = 0, midships is
 * x = 0 and the sea is y = 0. Proportions follow a Nimitz-class carrier:
 * 332.8 m overall, a flight deck 77 m at its widest, 40.8 m of beam, 11.3 m of draft.
 */
export const DECK_LENGTH = 332.8;
export const DECK_TOP_Y = 20;
export const DECK_THICKNESS = 1.6;
export const DECK_BOW_X = DECK_LENGTH / 2;
export const DECK_STERN_X = -DECK_LENGTH / 2;

export const RUNWAY_HALF_WIDTH = 16;

/** Meters from the stern. WIRE_ZONE reaches as far before and beyond them as a hook still finds one. */
export const ARRESTING_WIRES_FROM_STERN: readonly number[] = [65, 79, 93, 107];
export const WIRE_ZONE = {
  sternX: DECK_STERN_X + ARRESTING_WIRES_FROM_STERN[0] - 10,
  bowX: DECK_STERN_X + ARRESTING_WIRES_FROM_STERN[ARRESTING_WIRES_FROM_STERN.length - 1] + 6,
};

export type DeckKnot = readonly [x: number, z: number];

/** The deck's outline, stern to bow. */
export const PORT_EDGE: readonly DeckKnot[] = [
  [DECK_STERN_X, -15],
  [-150, -19],
  [-112, -21],
  [-78, -40],
  [28, -40],
  [54, -24],
  [118, -22],
  [150, -17],
  [DECK_BOW_X, -12],
];

export const STARBOARD_EDGE: readonly DeckKnot[] = [
  [DECK_STERN_X, 15],
  [-150, 19],
  [-122, 22],
  [-104, 37],
  [46, 37],
  [64, 24],
  [118, 22],
  [150, 17],
  [DECK_BOW_X, 12],
];

export const DECK_PORT_Z = Math.min(...PORT_EDGE.map(([, z]) => z));
export const DECK_STARBOARD_Z = Math.max(...STARBOARD_EDGE.map(([, z]) => z));
export const DECK_WIDTH = DECK_STARBOARD_Z - DECK_PORT_Z;
export const DECK_CENTER_Z = (DECK_STARBOARD_Z + DECK_PORT_Z) / 2;

export const portEdgeAt = (x: number): number => edgeAt(PORT_EDGE, x);
export const starboardEdgeAt = (x: number): number => edgeAt(STARBOARD_EDGE, x);

export const DECK_CORNERS_X: readonly number[] = [
  ...new Set([...PORT_EDGE, ...STARBOARD_EDGE].map(([x]) => x)),
].sort((a, b) => a - b);

export const ISLAND = {
  sternX: -50,
  bowX: -14,
  portZ: 24.5,
  starboardZ: 35,
};

export const HULL = {
  draft: 11.3,
  halfBeam: 20.4,
};

function edgeAt(edge: readonly DeckKnot[], x: number): number {
  const firstKnotAhead = edge.findIndex(([knotX]) => knotX >= x);
  const next = firstKnotAhead === -1 ? edge.length - 1 : Math.max(1, firstKnotAhead);
  const [fromX, fromZ] = edge[next - 1];
  const [toX, toZ] = edge[next];
  const share = Math.min(1, Math.max(0, (x - fromX) / (toX - fromX)));
  return fromZ + (toZ - fromZ) * share;
}
