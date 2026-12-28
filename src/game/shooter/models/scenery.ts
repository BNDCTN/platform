import { Part, ball, boulder, box, cone, gem, prism } from "./lowPoly";

const BARK = 0x7a5230;
const PINE_DARK = 0x2f7d4f;
const PINE_MID = 0x3d9960;
const PINE_LIGHT = 0x56b870;
const LEAF = 0x7cc24e;
const LEAF_DARK = 0x5da53a;
const LEAF_LIGHT = 0x9bd865;
const STONE = 0x9aa3ab;
const STONE_DARK = 0x7b858f;
const STRAW = 0xe8c35a;
const STRAW_BAND = 0xb98d2f;
const CRATE_WOOD = 0xc99a5b;
const CRATE_FRAME = 0x8d6234;
const LOG_WOOD = 0xa9764a;
const LOG_CUT_END = 0xd9b07a;
const MUSHROOM_STEM = 0xf4ead5;
const MUSHROOM_CAP = 0xe5484d;
const MUSHROOM_SPOT = 0xffffff;
const BLADE_GREEN = 0x4f9e3a;
const BLADE_GREEN_DARK = 0x3f8530;
const FLOWER_STEM = 0x4f9e3a;
const CLOUD_WHITE = 0xffffff;
const MOUNTAIN_ROCK = 0x7f93b0;
const MOUNTAIN_SHOULDER = 0x6c7f9c;
const SNOW = 0xf7fbff;
const SUN_YELLOW = 0xfff3b0;

export const PINE: readonly Part[] = [
  { shape: prism(6, 0.32, 1.6, 0.24), at: [0, 0.8, 0], colour: BARK },
  { shape: cone(7, 2.1, 2.8), at: [0, 2.6, 0], colour: PINE_DARK },
  { shape: cone(7, 1.6, 2.4), at: [0, 4.3, 0], colour: PINE_MID },
  { shape: cone(7, 1.05, 2.1), at: [0, 5.85, 0], colour: PINE_LIGHT },
];

export const ROUND_TREE: readonly Part[] = [
  { shape: prism(6, 0.3, 2.4, 0.22), at: [0, 1.2, 0], colour: BARK },
  { shape: ball(1.9), at: [0, 3.6, 0], colour: LEAF },
  { shape: ball(1.3), at: [1.1, 3.0, 0.4], colour: LEAF_DARK },
  { shape: ball(1.2), at: [-0.9, 3.1, -0.5], colour: LEAF_DARK },
  { shape: ball(1.0), at: [0.2, 4.9, 0.2], colour: LEAF_LIGHT },
];

/**
 * Its centre sits below its own radius, so the stone looks bedded in, not
 * placed. Only the big stone is solid: a box round all three would stop rounds
 * in the empty air above the small ones.
 */
export const BOULDER: readonly Part[] = [
  { shape: boulder(1.0), at: [0, 0.62, 0], colour: STONE, stretch: [1.25, 0.8, 1], role: "solid" },
  { shape: boulder(0.55), at: [0.95, 0.35, 0.5], colour: STONE_DARK, tiltDegrees: [20, 40, 0] },
  { shape: boulder(0.4), at: [-0.8, 0.25, 0.6], colour: STONE_DARK, tiltDegrees: [0, 15, 30] },
];

export const HAY_BALE: readonly Part[] = [
  { shape: prism(12, 0.7, 1.3), at: [0, 0.7, 0], colour: STRAW, tiltDegrees: [0, 0, 90], role: "solid" },
  { shape: prism(12, 0.72, 0.08), at: [0.4, 0.7, 0], colour: STRAW_BAND, tiltDegrees: [0, 0, 90], mirrored: true },
];

export const CRATE: readonly Part[] = [
  { shape: box(1, 1, 1), at: [0, 0.5, 0], colour: CRATE_WOOD, role: "solid" },
  { shape: box(0.12, 1.06, 0.12), at: [0.47, 0.5, 0.47], colour: CRATE_FRAME, mirrored: true },
  { shape: box(0.12, 1.06, 0.12), at: [0.47, 0.5, -0.47], colour: CRATE_FRAME, mirrored: true },
  { shape: box(0.94, 0.12, 0.12), at: [0, 0.94, 0.47], colour: CRATE_FRAME },
  { shape: box(0.94, 0.12, 0.12), at: [0, 0.06, 0.47], colour: CRATE_FRAME },
  { shape: box(0.94, 0.12, 0.12), at: [0, 0.94, -0.47], colour: CRATE_FRAME },
  { shape: box(0.94, 0.12, 0.12), at: [0, 0.06, -0.47], colour: CRATE_FRAME },
  { shape: box(0.1, 1.15, 0.04), at: [0, 0.5, 0.51], colour: CRATE_FRAME, tiltDegrees: [0, 0, 45] },
  { shape: box(0.1, 1.15, 0.04), at: [0, 0.5, -0.51], colour: CRATE_FRAME, tiltDegrees: [0, 0, 45] },
];

/** A sharpened stake: the walls are a row of these. */
export const PALISADE_LOG: readonly Part[] = [
  { shape: prism(6, 0.52, 6.3), at: [0, 3.15, 0], colour: LOG_WOOD },
  { shape: cone(6, 0.52, 0.9), at: [0, 6.75, 0], colour: LOG_CUT_END },
];

export const MUSHROOM: readonly Part[] = [
  { shape: prism(6, 0.07, 0.24, 0.05), at: [0, 0.12, 0], colour: MUSHROOM_STEM },
  { shape: cone(7, 0.24, 0.18), at: [0, 0.31, 0], colour: MUSHROOM_CAP },
  { shape: ball(0.035), at: [0.09, 0.31, 0.1], colour: MUSHROOM_SPOT },
  { shape: ball(0.035), at: [-0.1, 0.3, 0.05], colour: MUSHROOM_SPOT },
  { shape: ball(0.035), at: [0, 0.33, -0.12], colour: MUSHROOM_SPOT },
];

export const GRASS_TUFT: readonly Part[] = [
  { shape: cone(3, 0.04, 0.32), at: [0, 0.16, 0], colour: BLADE_GREEN },
  { shape: cone(3, 0.035, 0.26), at: [-0.07, 0.12, 0.02], colour: BLADE_GREEN_DARK, tiltDegrees: [0, 0, 25] },
  { shape: cone(3, 0.035, 0.24), at: [0.07, 0.11, -0.02], colour: BLADE_GREEN_DARK, tiltDegrees: [15, 0, -28] },
];

export function flower(petalColour: number): readonly Part[] {
  return [
    { shape: prism(3, 0.012, 0.3), at: [0, 0.15, 0], colour: FLOWER_STEM },
    { shape: gem(0.075), at: [0, 0.33, 0], colour: petalColour, stretch: [1, 0.6, 1] },
  ];
}

/** Hangs in the air: its origin is the middle of the cloud. */
export const CLOUD: readonly Part[] = [
  { shape: ball(7), at: [0, 0, 0], colour: CLOUD_WHITE, stretch: [1.5, 0.6, 1.1] },
  { shape: ball(5), at: [7, -0.5, 1], colour: CLOUD_WHITE, stretch: [1.3, 0.7, 1] },
  { shape: ball(4.5), at: [-7, -0.8, -1], colour: CLOUD_WHITE, stretch: [1.3, 0.65, 1] },
  { shape: ball(4), at: [2, 3, 0], colour: CLOUD_WHITE, stretch: [1.2, 0.8, 1] },
];

/**
 * The snow cap is a slightly wider cone with its apex just above the peak, so
 * it stands proud of the rock under it everywhere and never fights it for depth.
 */
export const MOUNTAIN: readonly Part[] = [
  { shape: cone(6, 60, 80), at: [0, 40, 0], colour: MOUNTAIN_ROCK },
  { shape: cone(6, 19.5, 25), at: [0, 68.1, 0], colour: SNOW },
  { shape: cone(5, 40, 50), at: [38, 25, 10], colour: MOUNTAIN_SHOULDER },
];

export const SUN_RADIUS_METRES = 30;

export const SUN: readonly Part[] = [
  { shape: ball(SUN_RADIUS_METRES, 1), at: [0, 0, 0], colour: SUN_YELLOW, role: "glow" },
];
