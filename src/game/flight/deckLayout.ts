/**
 * Carrier geometry, derived from src/assets/models/carrier.fbx.
 *
 * The model is 81.7 (X) x 116.0 (Y) x 439.1 (Z) model units with its deck top at y=44, its
 * bow toward -Z and its island on +X. In world space the ship is rotated -90deg
 * about Y, which points the bow at +X (the takeoff direction) and puts the
 * island to starboard (+Z), then scaled and sunk to its waterline.
 */
const MODEL = {
  deckTopY: 44,
  minX: -40.66,
  maxX: 41.02,
  minZ: -140.74,
  maxZ: 298.39,
  /** Port edge of the island: everything to port of it is open deck. */
  islandMinX: 14,
} as const;

/** The F16 model is 161 units long and a real F-16 is 15.06 m. */
export const UNITS_PER_METER = 10.7;

/** Scales the 439-unit hull to a 333 m supercarrier. */
export const CARRIER_SCALE = 8.11;
/** Hull depth below the waterline (11.3 m), so the ship sits in the water. */
export const CARRIER_DRAFT = 121;

/** Ship origin: deck centered on x=0, runway centerline on z=0. */
export const CARRIER_POSITION = {
  x: ((MODEL.maxZ + MODEL.minZ) / 2) * CARRIER_SCALE,
  y: -CARRIER_DRAFT,
  z: -((MODEL.minX + MODEL.islandMinX) / 2) * CARRIER_SCALE,
};

export const DECK_TOP_Y = MODEL.deckTopY * CARRIER_SCALE - CARRIER_DRAFT;
export const DECK_LENGTH = (MODEL.maxZ - MODEL.minZ) * CARRIER_SCALE;
export const DECK_WIDTH = (MODEL.maxX - MODEL.minX) * CARRIER_SCALE;
export const DECK_CENTER_Z =
  ((MODEL.maxX + MODEL.minX) / 2) * CARRIER_SCALE + CARRIER_POSITION.z;
export const DECK_BOW_X = DECK_LENGTH / 2;
export const DECK_STERN_X = -DECK_LENGTH / 2;

/**
 * The runway is centered on z=0 and spans from the deck's port edge to the
 * island, so its port edge and the deck's port edge are one and the same line.
 * Derived from the model directly, so it survives any lateral repositioning.
 */
export const RUNWAY_HALF_WIDTH = ((MODEL.islandMinX - MODEL.minX) / 2) * CARRIER_SCALE;
