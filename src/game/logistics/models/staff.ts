import { Part, box, prism } from "@/core/lowpoly/lowPoly";
import type { PushedThing, StaffRole } from "@/game/logistics/staffRoster";
import type { FigureLook, Footprint, HairStyle } from "./figure";

type Uniform = Omit<FigureLook, "skin" | "hair" | "hairStyle" | "wearsGlasses">;

/**
 * None of these is the green, amber or red that a cylinder's state is told by,
 * nor the logist's teal: a glance must still find the player and the stock.
 */
const UNIFORMS: Record<StaffRole, readonly Uniform[]> = {
  nurse: [
    { top: 0x7fb7e6, pants: 0x5a8fc4, hasShortSleeves: true, wearsBadge: true },
    { top: 0xb9a7e0, pants: 0x8f7fc0, hasShortSleeves: true, wearsBadge: true },
    { top: 0x9fd0e8, pants: 0xe9eef2, hasShortSleeves: true, wearsBadge: true, cap: 0x9fd0e8 },
  ],
  doctor: [
    {
      top: 0xf4f6f8,
      pants: 0x39485a,
      hasLongCoat: true,
      wearsStethoscope: true,
      carriesClipboard: true,
    },
    { top: 0xf4f6f8, pants: 0x5b6b7c, hasLongCoat: true, wearsStethoscope: true },
    { top: 0xf4f6f8, pants: 0x4d5a52, hasLongCoat: true, wearsBadge: true, carriesClipboard: true },
  ],
  storekeeper: [
    { top: 0x8a6f52, pants: 0x4f4a45, cap: 0x6b563f, vest: 0x4f5d6b },
    { top: 0x5f7187, pants: 0x3c4651, cap: 0x4a596b, vest: 0x39434e, carriesClipboard: true },
  ],
  cleaner: [{ top: 0xc7ced6, pants: 0x7d8894, cap: 0xaab4be, apron: 0x8f7fc0 }],
};

const SKIN_TONES = [0xe8b894, 0xc98f6b, 0x8d5a3c, 0xf1c9a8];
const HAIR_COLORS = [0x2b2118, 0x6b4a2e, 0xb9773a, 0xd8c08a, 0x8a8f96];
const HAIR_STYLES: readonly HairStyle[] = ["bun", "short", "long", "short"];
const ONE_IN_THIS_MANY_WEARS_GLASSES = 3;

/**
 * The same number always dresses the same person, so a shift's staff look
 * alike on every load. Each list is a different length and is stepped through
 * at a different stride, so the combinations do not repeat within one shift.
 */
export function staffLook(role: StaffRole, personNumber: number): FigureLook {
  const uniforms = UNIFORMS[role];
  return {
    ...uniforms[personNumber % uniforms.length],
    skin: SKIN_TONES[personNumber % SKIN_TONES.length],
    hair: HAIR_COLORS[(personNumber * 3 + 1) % HAIR_COLORS.length],
    hairStyle: HAIR_STYLES[(personNumber * 3) % HAIR_STYLES.length],
    wearsGlasses: personNumber % ONE_IN_THIS_MANY_WEARS_GLASSES === 1,
  };
}

/** A figure alone, seen from above. */
export const WALKING_FOOTPRINT: Footprint = {
  halfWidthMeters: 0.3,
  halfLengthMeters: 0.3,
  middleAheadMeters: 0,
};

/** Either pushed thing ends 1 m ahead of the walker, whose back is a quarter of a meter behind. */
export const PUSHING_FOOTPRINT: Footprint = {
  halfWidthMeters: 0.3,
  halfLengthMeters: 0.625,
  middleAheadMeters: 0.375,
};

const STEEL = 0xc5ced6;
const DARK_STEEL = 0x6d7a85;
const TIRE = 0x2b3238;

const castor = (x: number, z: number): Part => ({
  shape: prism(8, 0.05, 0.04),
  at: [x, 0.05, z],
  color: TIRE,
  tiltDegrees: [0, 0, 90],
  mirrored: true,
});

const handleBar = (): Part[] => [
  { shape: box(0.5, 0.03, 0.03), at: [0, 1.04, 0.3], color: DARK_STEEL },
  { shape: box(0.03, 0.2, 0.03), at: [0.24, 0.95, 0.32], color: DARK_STEEL, mirrored: true },
];

/**
 * Things pushed along in front of a walker, in the walker's own frame: the
 * handle bar is where a figure's hands are when its arms are on a handle.
 */
export const PUSHED_THINGS: Record<PushedThing, readonly Part[]> = {
  medicineCart: [
    ...handleBar(),
    { shape: box(0.03, 0.86, 0.03), at: [0.24, 0.47, 0.36], color: STEEL, mirrored: true },
    { shape: box(0.03, 0.86, 0.03), at: [0.24, 0.47, 0.94], color: STEEL, mirrored: true },
    { shape: box(0.52, 0.03, 0.64), at: [0, 0.88, 0.65], color: STEEL },
    { shape: box(0.52, 0.03, 0.64), at: [0, 0.5, 0.65], color: STEEL },
    { shape: box(0.52, 0.03, 0.64), at: [0, 0.16, 0.65], color: STEEL },
    castor(0.24, 0.4),
    castor(0.24, 0.9),
    { shape: box(0.3, 0.06, 0.2), at: [-0.06, 0.92, 0.55], color: 0xf4f6f8 },
    { shape: prism(6, 0.04, 0.12), at: [0.14, 0.95, 0.8], color: 0x6aa9d8 },
    { shape: prism(6, 0.035, 0.1), at: [0.02, 0.94, 0.84], color: 0xf4f6f8 },
    { shape: box(0.34, 0.14, 0.3), at: [0, 0.59, 0.66], color: 0x9fb7c9 },
  ],
  cleaningCart: [
    ...handleBar(),
    { shape: box(0.03, 0.6, 0.03), at: [0.2, 0.62, 0.36], color: DARK_STEEL, mirrored: true },
    { shape: box(0.5, 0.05, 0.72), at: [0, 0.14, 0.68], color: DARK_STEEL },
    castor(0.22, 0.42),
    castor(0.22, 0.94),
    { shape: box(0.38, 0.3, 0.34), at: [0, 0.32, 0.84], color: 0x4f86c6 },
    { shape: box(0.3, 0.1, 0.12), at: [0, 0.5, 0.94], color: 0x3d6ea8 },
    { shape: box(0.4, 0.5, 0.26), at: [0, 0.42, 0.5], color: 0xa99ad1 },
    { shape: prism(6, 0.018, 1.25), at: [0.12, 0.85, 0.82], color: 0xb9905f, tiltDegrees: [-8, 0, 0] },
    { shape: box(0.26, 0.06, 0.1), at: [0.12, 0.24, 0.9], color: 0xe9eef2 },
  ],
};
