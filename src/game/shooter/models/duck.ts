import { Part, ball, cone } from "@/core/lowpoly/lowPoly";

const RUBBER_YELLOW = 0xffd23f;
const WING_YELLOW = 0xf2b705;
const BEAK_ORANGE = 0xff7b1c;
const PUPIL = 0x1d1d1f;

export const DUCK: readonly Part[] = [
  { shape: ball(0.65), at: [0, 0.52, -0.05], color: RUBBER_YELLOW, stretch: [1, 0.8, 1.25], role: "solid" },
  { shape: ball(0.42), at: [0, 1.18, 0.3], color: RUBBER_YELLOW, role: "solid" },

  { shape: cone(4, 0.26, 0.5), at: [0, 0.8, -0.8], color: WING_YELLOW, tiltDegrees: [-55, 0, 0] },
  { shape: ball(0.3), at: [0.6, 0.6, -0.1], color: WING_YELLOW, stretch: [0.35, 0.7, 1.1], tiltDegrees: [15, 0, 0], mirrored: true },

  { shape: cone(4, 0.2, 0.4), at: [0, 1.12, 0.74], color: BEAK_ORANGE, stretch: [1.3, 1, 0.5], tiltDegrees: [90, 0, 0] },
  { shape: ball(0.075), at: [0.2, 1.3, 0.62], color: PUPIL, mirrored: true },
];
