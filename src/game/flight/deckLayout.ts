/**
 * Carrier geometry shared by the ship itself, the spawn point and the props
 * placed on deck. Kept dependency-free so any of them can read it.
 */
export const DECK_TOP_Y = 26;
export const DECK_LENGTH = 900;
export const DECK_WIDTH = 420;
export const DECK_THICKNESS = 4;
export const HULL_HEIGHT = 30;

/** The runway is centered on z=0; this is half its width. */
export const RUNWAY_HALF_WIDTH = 105;
/** Offset so the runway's port edge coincides with the deck's port edge. */
export const DECK_CENTER_Z = DECK_WIDTH / 2 - RUNWAY_HALF_WIDTH;
