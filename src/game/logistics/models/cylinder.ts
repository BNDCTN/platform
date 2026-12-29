import { Part, prism } from "@/core/lowpoly/lowPoly";
import { CYLINDER } from "@/game/logistics/constants";

const { radiusMeters, bodyHeightMeters, shoulderHeightMeters, valveHeightMeters } = CYLINDER;

const SIDES = 10;
/** Pale enough that a spent cylinder, which is nearly all shell, reads as gray and not as black. */
export const SHELL_GRAY = 0x7b8790;
export const BRASS = 0xc9a227;
/** Painted through the instance color, so the vertex color has to leave it untouched. */
const TINTED = 0xffffff;

/** The shell shows wherever the level sleeve has dropped away, so it is a little thinner. */
const SHELL_RADIUS_METERS = radiusMeters * 0.84;
const NECK_RADIUS_METERS = radiusMeters * 0.5;
const VALVE_RADIUS_METERS = 0.05;

/**
 * A cylinder is four parts in three meshes: the shell and valve never change,
 * the shoulder takes the color of the state, and the sleeve takes it too and
 * is squashed down to the fraction of pressure left.
 */
export const CYLINDER_SHELL: readonly Part[] = [
  {
    shape: prism(SIDES, SHELL_RADIUS_METERS, bodyHeightMeters),
    at: [0, bodyHeightMeters / 2, 0],
    color: SHELL_GRAY,
  },
  {
    shape: prism(6, VALVE_RADIUS_METERS, valveHeightMeters),
    at: [0, bodyHeightMeters + shoulderHeightMeters + valveHeightMeters / 2, 0],
    color: BRASS,
  },
];

export const CYLINDER_SHOULDER: readonly Part[] = [
  {
    shape: prism(SIDES, radiusMeters, shoulderHeightMeters, NECK_RADIUS_METERS),
    at: [0, bodyHeightMeters + shoulderHeightMeters / 2, 0],
    color: TINTED,
  },
];

/** Stands on the origin, so scaling it along y lowers its top and leaves its foot in place. */
export const CYLINDER_LEVEL_SLEEVE: readonly Part[] = [
  {
    shape: prism(SIDES, radiusMeters, bodyHeightMeters),
    at: [0, bodyHeightMeters / 2, 0],
    color: TINTED,
  },
];
