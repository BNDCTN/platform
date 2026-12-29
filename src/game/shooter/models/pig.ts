import { Part, ball, box, cone, prism } from "@/core/lowpoly/lowPoly";

const PIG_PINK = 0xff9eb5;
const SNOUT_PINK = 0xf2748f;
const PUPIL = 0x1d1d1f;

export const PIG: readonly Part[] = [
  { shape: box(0.28, 0.35, 0.28), at: [0.35, 0.175, 0.42], color: SNOUT_PINK, role: "solid", mirrored: true },
  { shape: box(0.28, 0.35, 0.28), at: [0.35, 0.175, -0.42], color: SNOUT_PINK, role: "solid", mirrored: true },
  { shape: box(1.1, 0.85, 1.3), at: [0, 0.75, 0], color: PIG_PINK, role: "solid" },
  { shape: box(0.8, 0.7, 0.5), at: [0, 0.95, 0.8], color: PIG_PINK, role: "solid" },

  { shape: prism(8, 0.2, 0.18), at: [0, 0.86, 1.1], color: SNOUT_PINK, tiltDegrees: [90, 0, 0] },
  { shape: box(0.05, 0.1, 0.03), at: [0.07, 0.86, 1.195], color: PUPIL, mirrored: true },
  { shape: box(0.1, 0.12, 0.04), at: [0.24, 1.1, 1.06], color: PUPIL, mirrored: true },
  { shape: cone(4, 0.16, 0.3), at: [0.3, 1.4, 0.75], color: SNOUT_PINK, tiltDegrees: [0, 0, -25], mirrored: true },

  { shape: ball(0.11), at: [0, 0.95, -0.7], color: SNOUT_PINK },
];
