import { Part, Triple, box, prism } from "@/core/lowpoly/lowPoly";
import type { FigureLook, Footprint } from "./figure";

const CART_STEEL = 0x8fa3b0;
const CART_DARK = 0x56646e;
const TIRE = 0x2b3238;
const HUB = 0xc9d3da;
const BUMPER = 0x3d4a54;

const DECK_TOP_METERS = 0.28;

export const LOGIST_LOOK: FigureLook = {
  top: 0x2f8f83,
  pants: 0x2f3f52,
  skin: 0xe8b894,
  hair: 0x4a3526,
  cap: 0x236d64,
  wearsBadge: true,
};

/**
 * Behind the cart's handle, in the cart's frame. Cart and logist together are
 * 1.65 m long and centered on the origin, so they overhang the 1.4 m square
 * collider by a hand's width at each end, which the wall thickness hides.
 */
export const LOGIST_STANDS_AT: Triple = [0, 0, -0.62];

/** Cart and logist together seen from above, bumper to the logist's back. */
export const CART_FOOTPRINT: Footprint = {
  halfWidthMeters: 0.45,
  halfLengthMeters: 0.875,
  middleAheadMeters: 0,
};

const wheel = (x: number, z: number): Part[] => [
  { shape: prism(10, 0.1, 0.06), at: [x, 0.1, z], color: TIRE, tiltDegrees: [0, 0, 90], mirrored: true },
  { shape: prism(6, 0.045, 0.07), at: [x, 0.1, z], color: HUB, tiltDegrees: [0, 0, 90], mirrored: true },
];

/** The cylinder cart, front toward +z, its handle bar 1.02 m up at the back. */
export const CART: readonly Part[] = [
  { shape: box(0.86, 0.08, 1.19), at: [0, DECK_TOP_METERS - 0.04, 0.235], color: CART_STEEL },
  ...wheel(0.38, -0.2),
  ...wheel(0.38, 0.7),
  { shape: box(0.04, 0.18, 1.19), at: [0.41, 0.37, 0.235], color: CART_DARK, mirrored: true },
  { shape: box(0.86, 0.18, 0.04), at: [0, 0.37, 0.81], color: CART_DARK },
  { shape: box(0.9, 0.07, 0.05), at: [0, 0.24, 0.85], color: BUMPER },
  { shape: box(0.04, 0.75, 0.04), at: [0.36, 0.65, -0.36], color: CART_DARK, mirrored: true },
  { shape: box(0.76, 0.05, 0.05), at: [0, 1.02, -0.38], color: CART_DARK },
  // the rail that keeps the cylinders from tipping off the open back
  { shape: box(0.76, 0.03, 0.03), at: [0, 0.62, -0.36], color: CART_STEEL },
];

const CART_COLUMN_X_METERS = [-0.2, 0.2];
const CART_ROW_Z_METERS = [-0.12, 0.25, 0.62];

/** Where each of the cart's six cylinders stands, in the cart's own frame. */
export const CART_SLOTS: readonly Triple[] = CART_ROW_Z_METERS.flatMap((z) =>
  CART_COLUMN_X_METERS.map((x): Triple => [x, DECK_TOP_METERS, z])
);
