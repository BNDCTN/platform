import { Part, ball, box, prism } from "./lowPoly";

const SHELL = 0x4fa3d1;
const FACEPLATE = 0xcfd8dc;
const GUNMETAL = 0x37474f;
const BOLT_RED = 0xe5484d;
const LAMP_YELLOW = 0xffe066;
const LAMP_GREEN = 0x7bd88f;

export const ROBOT: readonly Part[] = [
  { shape: box(0.32, 0.3, 0.42), at: [0.3, 0.15, 0], colour: GUNMETAL, role: "solid", mirrored: true },
  { shape: box(1.1, 0.7, 0.8), at: [0, 0.65, 0], colour: SHELL, role: "solid" },
  { shape: box(0.9, 0.5, 0.7), at: [0, 1.35, 0], colour: FACEPLATE, role: "solid" },
  { shape: prism(6, 0.16, 0.1), at: [0, 1.05, 0], colour: GUNMETAL },

  { shape: box(0.2, 0.55, 0.26), at: [0.68, 0.66, 0], colour: FACEPLATE, tiltDegrees: [0, 0, 10], mirrored: true },
  { shape: ball(0.15), at: [0.74, 0.34, 0], colour: GUNMETAL, mirrored: true },

  { shape: box(0.56, 0.34, 0.04), at: [0, 0.68, 0.41], colour: GUNMETAL },
  { shape: box(0.1, 0.1, 0.04), at: [-0.15, 0.72, 0.44], colour: BOLT_RED, role: "glow" },
  { shape: box(0.1, 0.1, 0.04), at: [0, 0.72, 0.44], colour: LAMP_YELLOW, role: "glow" },
  { shape: box(0.1, 0.1, 0.04), at: [0.15, 0.72, 0.44], colour: LAMP_GREEN, role: "glow" },

  { shape: box(0.22, 0.2, 0.05), at: [0.21, 1.42, 0.36], colour: LAMP_YELLOW, role: "glow", mirrored: true },
  { shape: box(0.46, 0.07, 0.05), at: [0, 1.2, 0.36], colour: GUNMETAL },
  { shape: prism(6, 0.11, 0.12), at: [0.5, 1.35, 0], colour: BOLT_RED, tiltDegrees: [0, 0, 90], mirrored: true },

  { shape: prism(4, 0.025, 0.3), at: [0, 1.75, 0], colour: GUNMETAL },
  { shape: ball(0.09), at: [0, 1.93, 0], colour: BOLT_RED, role: "glow" },
];
