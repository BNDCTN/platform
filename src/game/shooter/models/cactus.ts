import { Part, Triple, ball, box, gem, prism } from "@/core/lowpoly/lowPoly";

const TERRACOTTA = 0xc8643c;
const TERRACOTTA_RIM = 0xa84f2d;
const CACTUS_GREEN = 0x4caf50;
const ARM_GREEN = 0x3d9142;
const FLOWER_PINK = 0xff6fae;
const SCOWL = 0x1d1d1f;

/** Turns a six-sided trunk so a flat face, not an edge, carries the scowl. */
const FACE_FORWARD: Triple = [0, 30, 0];

export const CACTUS: readonly Part[] = [
  { shape: prism(8, 0.42, 0.5, 0.55), at: [0, 0.25, 0], color: TERRACOTTA, role: "solid" },
  { shape: prism(8, 0.6, 0.12), at: [0, 0.5, 0], color: TERRACOTTA_RIM, role: "solid" },
  { shape: prism(6, 0.38, 1.0, 0.34), at: [0, 1.0, 0], color: CACTUS_GREEN, tiltDegrees: FACE_FORWARD, role: "solid" },
  { shape: ball(0.34), at: [0, 1.5, 0], color: CACTUS_GREEN, stretch: [1, 0.6, 1], role: "solid" },

  { shape: prism(6, 0.13, 0.36), at: [-0.5, 0.95, 0], color: ARM_GREEN, tiltDegrees: [0, 0, 90], role: "solid" },
  { shape: prism(6, 0.13, 0.42), at: [-0.62, 1.16, 0], color: ARM_GREEN, role: "solid" },
  { shape: ball(0.13), at: [-0.62, 1.38, 0], color: ARM_GREEN },
  { shape: prism(6, 0.13, 0.36), at: [0.5, 1.12, 0], color: ARM_GREEN, tiltDegrees: [0, 0, 90], role: "solid" },
  { shape: prism(6, 0.13, 0.3), at: [0.62, 1.27, 0], color: ARM_GREEN, role: "solid" },
  { shape: ball(0.13), at: [0.62, 1.43, 0], color: ARM_GREEN },

  { shape: gem(0.14), at: [0.08, 1.74, 0.04], color: FLOWER_PINK, stretch: [1, 0.7, 1] },

  { shape: ball(0.07), at: [0.14, 1.2, 0.33], color: SCOWL, mirrored: true },
  { shape: box(0.2, 0.05, 0.05), at: [0.14, 1.32, 0.34], color: SCOWL, tiltDegrees: [0, 0, 22], mirrored: true },
  { shape: box(0.2, 0.05, 0.05), at: [0, 1.0, 0.345], color: SCOWL },
];
