import { Part, ball, box, cone, prism } from "@/core/lowpoly/lowPoly";

/**
 * What stands outside the building. Each origin is on the ground under the
 * model's middle and the front is toward +z.
 */
const BARK = 0x7a5a3c;
const FOLIAGE = 0x5d9447;
const FOLIAGE_PALE = 0x79aa58;
const FOLIAGE_DEEP = 0x4c7f3f;
const PINE_NEEDLES = 0x3f7355;
const TIRE = 0x2b3238;
const CAR_GLASS = 0x4a5a66;
const LAMP_STEEL = 0x56646e;

/** About 5 m tall with a 2 m crown; scaled up to half as big again where it is scattered. */
export const ROUND_TREE: readonly Part[] = [
  { shape: prism(6, 0.22, 2.4, 0.15), at: [0, 1.2, 0], color: BARK },
  { shape: ball(1.5), at: [0, 3.4, 0], color: FOLIAGE },
  { shape: ball(1.1), at: [0.85, 3.9, 0.3], color: FOLIAGE_PALE },
  { shape: ball(1), at: [-0.75, 3.75, -0.4], color: FOLIAGE_DEEP },
  { shape: ball(0.8), at: [0.1, 4.6, -0.2], color: FOLIAGE_PALE },
];

export const CONIFER: readonly Part[] = [
  { shape: prism(6, 0.2, 1.4, 0.14), at: [0, 0.7, 0], color: BARK },
  { shape: cone(7, 1.5, 2.2), at: [0, 2.2, 0], color: PINE_NEEDLES },
  { shape: cone(7, 1.15, 1.9), at: [0, 3.5, 0], color: 0x4a8363 },
  { shape: cone(7, 0.75, 1.6), at: [0, 4.7, 0], color: PINE_NEEDLES },
];

/** Short enough for a courtyard: at 3 m it hides only 2 m of ground behind it from the camera. */
export const SMALL_TREE: readonly Part[] = [
  { shape: prism(6, 0.12, 1.3, 0.09), at: [0, 0.65, 0], color: BARK },
  { shape: ball(0.9), at: [0, 1.95, 0], color: FOLIAGE_PALE },
  { shape: ball(0.62), at: [0.4, 2.45, 0.15], color: FOLIAGE },
  { shape: ball(0.55), at: [-0.35, 2.4, -0.2], color: FOLIAGE_DEEP },
];

export const BUSH: readonly Part[] = [
  { shape: ball(0.55), at: [0, 0.4, 0], color: FOLIAGE },
  { shape: ball(0.42), at: [0.4, 0.34, 0.12], color: FOLIAGE_PALE },
  { shape: ball(0.38), at: [-0.36, 0.3, -0.1], color: FOLIAGE_DEEP },
];

const BLOSSOMS = [0xffffff, 0xd9c2f0, 0xf6d5e6, 0xbcd9f5];

export const FLOWER_BED: readonly Part[] = [
  { shape: prism(8, 1, 0.14, 0.9), at: [0, 0.07, 0], color: 0x6b5340 },
  ...[0, 1, 2, 3, 4, 5, 6].map((flower): Part => {
    const bearing = (flower / 7) * Math.PI * 2;
    const reach = flower % 2 === 0 ? 0.55 : 0.28;
    return {
      shape: ball(0.16),
      at: [Math.sin(bearing) * reach, 0.24, Math.cos(bearing) * reach],
      color: BLOSSOMS[flower % BLOSSOMS.length],
    };
  }),
  { shape: ball(0.22), at: [0, 0.26, 0], color: FOLIAGE },
];

export const LAMP_POST: readonly Part[] = [
  { shape: prism(6, 0.12, 0.3), at: [0, 0.15, 0], color: LAMP_STEEL },
  { shape: prism(6, 0.06, 4), at: [0, 2.2, 0], color: LAMP_STEEL },
  { shape: box(0.1, 0.08, 0.9), at: [0, 4.2, 0.4], color: LAMP_STEEL },
  // unlit: every shift is a day shift
  { shape: box(0.26, 0.08, 0.5), at: [0, 4.14, 0.75], color: 0xe9eef2 },
];

export const GARDEN_BENCH: readonly Part[] = [
  { shape: box(1.6, 0.06, 0.45), at: [0, 0.45, 0.02], color: 0xb58d5f },
  { shape: box(1.6, 0.3, 0.05), at: [0, 0.75, -0.2], color: 0xb58d5f, tiltDegrees: [-8, 0, 0] },
  { shape: box(0.08, 0.45, 0.45), at: [0.68, 0.225, 0], color: LAMP_STEEL, mirrored: true },
];

export const BOLLARD: readonly Part[] = [
  { shape: prism(8, 0.09, 0.9), at: [0, 0.45, 0], color: 0x6d7a85 },
  { shape: prism(8, 0.095, 0.12), at: [0, 0.72, 0], color: 0xf2f4f6 },
];

const PORCH_STONE = 0xcfc8b8;
const DOOR_MAT = 0x4a5868;
const PLANTER = 0xe9e4da;
const PLANTER_SOIL = 0x5b4636;
const CANOPY_ROOF = 0x6f8fb0;
const CANOPY_TRIM = 0xe9eef2;

/**
 * What marks a way into the building. The origin is on the wall's line in the
 * middle of the doorway, and the way out is +z. The slab starts at the wall's
 * outer face, half a wall from the origin.
 */
export const ENTRANCE_PORCH: readonly Part[] = [
  { shape: box(4.4, 0.05, 1.5), at: [0, 0, 0.9], color: PORCH_STONE },
  { shape: box(2.1, 0.02, 0.85), at: [0, 0.035, 0.72], color: DOOR_MAT },
  { shape: box(0.7, 0.42, 0.7), at: [1.8, 0.23, 0.6], color: PLANTER, mirrored: true },
  { shape: box(0.58, 0.04, 0.58), at: [1.8, 0.45, 0.6], color: PLANTER_SOIL, mirrored: true },
  { shape: ball(0.4), at: [1.8, 0.68, 0.6], color: FOLIAGE, mirrored: true },
  { shape: ball(0.26), at: [1.64, 0.84, 0.72], color: FOLIAGE_PALE, mirrored: true },
];

/** A flat roof over the porch, a little taller than the waist-high walls so it reads as a roof. */
export const ENTRANCE_CANOPY: readonly Part[] = [
  { shape: box(3.4, 0.1, 1.7), at: [0, 1.45, 1.05], color: CANOPY_ROOF },
  { shape: box(3.56, 0.14, 0.08), at: [0, 1.45, 1.94], color: CANOPY_TRIM },
  { shape: box(0.08, 0.14, 1.7), at: [1.74, 1.45, 1.05], color: CANOPY_TRIM, mirrored: true },
  { shape: box(0.1, 1.4, 0.1), at: [1.6, 0.7, 1.8], color: LAMP_STEEL, mirrored: true },
];

const wheel = (x: number, z: number, radius: number): Part => ({
  shape: prism(10, radius, 0.22),
  at: [x, radius, z],
  color: TIRE,
  tiltDegrees: [0, 0, 90],
  mirrored: true,
});

/** Painted white: each parked copy is tinted to its own color. */
export const CAR: readonly Part[] = [
  wheel(0.8, 1.3, 0.32),
  wheel(0.8, -1.3, 0.32),
  { shape: box(1.75, 0.5, 4.2), at: [0, 0.6, 0], color: 0xffffff },
  { shape: box(1.55, 0.5, 2.1), at: [0, 1.08, -0.25], color: CAR_GLASS },
  { shape: box(1.6, 0.06, 1.9), at: [0, 1.36, -0.25], color: 0xffffff },
  { shape: box(1.5, 0.1, 0.06), at: [0, 0.72, 2.1], color: 0xf2f4f6 },
  { shape: box(1.5, 0.1, 0.06), at: [0, 0.72, -2.1], color: 0x8f3a4a },
];

/** A patient-transport van: white with a blue band, a light bar on the roof. */
export const TRANSPORT_VAN: readonly Part[] = [
  wheel(0.9, 1.7, 0.36),
  wheel(0.9, -1.6, 0.36),
  { shape: box(2, 1.75, 3.5), at: [0, 1.3, -0.75], color: 0xf4f6f8 },
  { shape: box(2, 1.2, 1.7), at: [0, 1.02, 1.8], color: 0xf4f6f8 },
  { shape: box(1.8, 0.55, 0.9), at: [0, 1.55, 1.75], color: CAR_GLASS, tiltDegrees: [-18, 0, 0] },
  { shape: box(2.02, 0.3, 5.2), at: [0, 0.95, 0.05], color: 0x4f86c6 },
  { shape: box(1.2, 0.12, 0.3), at: [0, 2.24, 0.6], color: 0x7fb8ff, role: "glow" },
  { shape: box(1.9, 0.14, 0.1), at: [0, 0.5, 2.66], color: 0x6d7a85 },
];
