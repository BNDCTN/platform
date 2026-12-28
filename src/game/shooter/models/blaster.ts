import { Part, Triple, ball, box, cone, gem, prism } from "./lowPoly";

const CASING_ORANGE = 0xff8a3d;
const ACCENT_TEAL = 0x2ec4b6;
const GRIP_DARK = 0x2b2d42;
export const PLASMA_LIME = 0xb6ff3b;
const FLASH_WHITE = 0xfffbe0;

/** A prism stands along y; these lay it along the barrel, which points down -z. */
const ALONG_BARREL: Triple = [-90, 0, 0];
const BARREL_AXIS_HEIGHT = 0.007;

/** Where rounds leave it, in the same frame as the parts. */
export const BLASTER_MUZZLE: Triple = [0, BARREL_AXIS_HEIGHT, -0.395];

/** Held rather than standing: the origin is the top of the grip, not the floor. */
export const BLASTER: readonly Part[] = [
  { shape: box(0.07, 0.085, 0.24), at: [0, 0, -0.035], colour: CASING_ORANGE },
  { shape: box(0.02, 0.02, 0.14), at: [0, 0.052, -0.055], colour: GRIP_DARK },
  { shape: cone(6, 0.03, 0.04), at: [0, 0, 0.105], colour: ACCENT_TEAL, tiltDegrees: [90, 0, 0] },

  { shape: prism(8, 0.025, 0.2), at: [0, BARREL_AXIS_HEIGHT, -0.245], colour: GRIP_DARK, tiltDegrees: ALONG_BARREL },
  { shape: prism(8, 0.038, 0.02), at: [0, BARREL_AXIS_HEIGHT, -0.195], colour: ACCENT_TEAL, tiltDegrees: ALONG_BARREL },
  { shape: prism(8, 0.038, 0.02), at: [0, BARREL_AXIS_HEIGHT, -0.245], colour: ACCENT_TEAL, tiltDegrees: ALONG_BARREL },
  { shape: prism(8, 0.038, 0.02), at: [0, BARREL_AXIS_HEIGHT, -0.295], colour: ACCENT_TEAL, tiltDegrees: ALONG_BARREL },
  { shape: prism(8, 0.028, 0.056, 0.052), at: [0, BARREL_AXIS_HEIGHT, -0.365], colour: CASING_ORANGE, tiltDegrees: ALONG_BARREL },

  { shape: prism(6, 0.045, 0.02), at: [0, 0.05, 0.04], colour: GRIP_DARK },
  { shape: ball(0.04, 1), at: [0, 0.082, 0.04], colour: PLASMA_LIME, role: "glow" },

  { shape: box(0.05, 0.14, 0.063), at: [0, -0.1, 0.063], colour: GRIP_DARK, tiltDegrees: [-20, 0, 0] },
  { shape: box(0.014, 0.014, 0.07), at: [0, -0.06, -0.02], colour: GRIP_DARK },
  { shape: box(0.012, 0.045, 0.08), at: [0.043, 0.012, 0.075], colour: ACCENT_TEAL, tiltDegrees: [0, 0, -35], mirrored: true },
];

export const MUZZLE_FLASH: readonly Part[] = [
  { shape: gem(0.05), at: [0, 0, 0], colour: FLASH_WHITE, stretch: [1, 1, 2.2], role: "glow" },
  { shape: gem(0.035), at: [0, 0, 0], colour: PLASMA_LIME, stretch: [2.4, 0.5, 1], role: "glow" },
  { shape: gem(0.035), at: [0, 0, 0], colour: PLASMA_LIME, stretch: [0.5, 2.4, 1], role: "glow" },
];
