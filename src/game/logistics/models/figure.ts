import { Part, ball, box, prism } from "@/core/lowpoly/lowPoly";

/** Seen from above: half extents about a middle that may lie ahead of where the feet are. */
export interface Footprint {
  halfWidthMeters: number;
  halfLengthMeters: number;
  middleAheadMeters: number;
}

export type HairStyle = "short" | "bun" | "long";

export interface FigureLook {
  top: number;
  pants: number;
  skin: number;
  hair: number;
  hairStyle?: HairStyle;
  /** Worn over the hair. */
  cap?: number;
  /** The top hangs to the knee, as a coat does. */
  hasLongCoat?: boolean;
  /** Bare forearms, as scrubs leave them. */
  hasShortSleeves?: boolean;
  /** Worn open over the top. */
  vest?: number;
  apron?: number;
  wearsBadge?: boolean;
  wearsStethoscope?: boolean;
  wearsGlasses?: boolean;
  carriesClipboard?: boolean;
}

/** Where the limbs hang from and bend, above the floor under the figure. */
export const FIGURE_JOINTS = {
  hipHeightMeters: 0.78,
  hipHalfWidthMeters: 0.09,
  kneeBelowHipMeters: 0.38,
  shoulderHeightMeters: 1.32,
  shoulderHalfWidthMeters: 0.28,
  elbowBelowShoulderMeters: 0.27,
  neckHeightMeters: 1.4,
};

const SHOE = 0x2b3238;
const PAPER = 0xf4f6f8;
const BOARD = 0x8a6f52;
const RUBBER = 0x2f3a44;

/**
 * A person as the tables of their joints, so each can turn by itself. The body
 * stands on the floor facing +z; every other table hangs from the origin at
 * its own joint: the head from the neck, a thigh from the hip, a shin from the
 * knee, an upper arm from the shoulder and a forearm from the elbow.
 */
export interface FigureParts {
  body: readonly Part[];
  head: readonly Part[];
  thigh: readonly Part[];
  shin: readonly Part[];
  upperArm: readonly Part[];
  forearm: readonly Part[];
  /** Added to the left forearm only. */
  heldInLeftHand: readonly Part[];
}

export function figureParts(look: FigureLook): FigureParts {
  return {
    body: bodyOf(look),
    head: headOf(look),
    thigh: [{ shape: box(0.16, 0.4, 0.19), at: [0, -0.19, 0], color: look.pants }],
    shin: [
      { shape: box(0.14, 0.34, 0.17), at: [0, -0.16, 0], color: look.pants },
      { shape: box(0.16, 0.08, 0.27), at: [0, -0.36, 0.04], color: SHOE },
    ],
    upperArm: [{ shape: box(0.115, 0.29, 0.135), at: [0, -0.13, 0], color: look.top }],
    forearm: [
      {
        shape: box(0.1, 0.24, 0.12),
        at: [0, -0.11, 0],
        color: look.hasShortSleeves ? look.skin : look.top,
      },
      { shape: box(0.1, 0.1, 0.11), at: [0, -0.27, 0], color: look.skin },
    ],
    heldInLeftHand: look.carriesClipboard ? CLIPBOARD : [],
  };
}

/** Flat against the leg while the arm hangs; it comes up face first when the forearm is raised. */
const CLIPBOARD: readonly Part[] = [
  { shape: box(0.22, 0.3, 0.02), at: [0.03, -0.3, 0.075], color: BOARD },
  { shape: box(0.18, 0.24, 0.01), at: [0.03, -0.3, 0.09], color: PAPER },
];

function bodyOf(look: FigureLook): Part[] {
  return [
    { shape: box(0.34, 0.18, 0.22), at: [0, 0.82, 0], color: look.pants },
    { shape: box(0.46, 0.5, 0.27), at: [0, 1.14, 0], color: look.top },
    { shape: box(0.12, 0.08, 0.12), at: [0, 1.41, 0], color: look.skin },
    ...(look.hasLongCoat ? coatHem(look.top) : []),
    ...(look.vest === undefined ? [] : vest(look.vest)),
    ...(look.apron === undefined ? [] : apron(look.apron)),
    ...(look.wearsBadge ? BADGE : []),
    ...(look.wearsStethoscope ? STETHOSCOPE : []),
  ];
}

const coatHem = (color: number): Part[] => [
  { shape: box(0.46, 0.34, 0.28), at: [0, 0.72, 0], color },
];

/** A little wider than the top it is worn over, and open down the front. */
const vest = (color: number): Part[] => [
  { shape: box(0.49, 0.36, 0.2), at: [0, 1.21, -0.045], color },
  { shape: box(0.16, 0.36, 0.1), at: [0.165, 1.21, 0.095], color, mirrored: true },
];

const apron = (color: number): Part[] => [
  { shape: box(0.36, 0.66, 0.02), at: [0, 0.98, 0.15], color },
  { shape: box(0.3, 0.03, 0.3), at: [0, 1.395, 0], color },
];

const BADGE: readonly Part[] = [
  { shape: box(0.075, 0.1, 0.012), at: [0.12, 1.23, 0.142], color: PAPER },
];

/** Round the neck and down the chest: from above it is the dark collar that tells a doctor. */
const STETHOSCOPE: readonly Part[] = [
  { shape: box(0.22, 0.03, 0.22), at: [0, 1.4, 0], color: RUBBER },
  { shape: box(0.025, 0.2, 0.02), at: [0.075, 1.3, 0.145], color: RUBBER, mirrored: true },
  {
    shape: prism(8, 0.035, 0.02),
    at: [0.075, 1.18, 0.15],
    color: 0xc5ced6,
    tiltDegrees: [90, 0, 0],
  },
];

function headOf(look: FigureLook): Part[] {
  return [
    { shape: ball(0.15), at: [0, 0.13, 0], color: look.skin },
    ...(look.cap === undefined ? hairOf(look) : capOver(look.cap, look.hair)),
    ...(look.wearsGlasses ? GLASSES : []),
  ];
}

function hairOf(look: FigureLook): Part[] {
  const crown: Part = { shape: prism(8, 0.165, 0.09), at: [0, 0.25, -0.01], color: look.hair };
  switch (look.hairStyle ?? "short") {
    case "short":
      return [crown, { shape: box(0.28, 0.2, 0.09), at: [0, 0.13, -0.12], color: look.hair }];
    case "bun":
      return [
        crown,
        { shape: box(0.28, 0.2, 0.09), at: [0, 0.13, -0.12], color: look.hair },
        { shape: ball(0.085), at: [0, 0.25, -0.19], color: look.hair },
      ];
    case "long":
      return [
        crown,
        { shape: box(0.31, 0.38, 0.11), at: [0, 0.05, -0.13], color: look.hair },
        {
          shape: box(0.05, 0.24, 0.17),
          at: [0.155, 0.11, -0.03],
          color: look.hair,
          mirrored: true,
        },
      ];
  }
}

const capOver = (color: number, hair: number): Part[] => [
  { shape: prism(8, 0.16, 0.07), at: [0, 0.27, 0], color },
  { shape: box(0.2, 0.03, 0.12), at: [0, 0.25, 0.16], color },
  { shape: box(0.27, 0.1, 0.07), at: [0, 0.13, -0.12], color: hair },
];

const GLASSES: readonly Part[] = [
  { shape: box(0.27, 0.04, 0.02), at: [0, 0.15, 0.145], color: RUBBER },
];
