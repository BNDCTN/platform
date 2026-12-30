import { Part, ball, box, cone, prism } from "@/core/lowpoly/lowPoly";
import type { BurstName } from "./Explosions";

export interface TargetKind {
  label: string;
  parts: readonly Part[];
  /** Cannon rounds it takes. */
  hitPoints: number;
  /** A sphere generous enough that a round passing through the silhouette counts. */
  hitRadiusMeters: number;
  hitCenterHeightMeters: number;
  score: number;
  burst: BurstName;
  afloat?: boolean;
}

const PAINT = {
  signalOrange: 0xf2622e,
  white: 0xf1f1ec,
  gunmetal: 0x3b4046,
  slate: 0x59626b,
  darkSlate: 0x2f3338,
  warningRed: 0xd9431e,
  deckRed: 0x7c2d22,
  cabinGray: 0xcfd4d8,
  glass: 0x1d2a33,
  exhaust: 0xffb347,
};

const BALLOON: TargetKind = {
  label: "BALLOON",
  hitPoints: 1,
  hitRadiusMeters: 6.5,
  hitCenterHeightMeters: 0,
  score: 100,
  burst: "balloonPop",
  parts: [
    { shape: ball(5, 1), at: [0, 0, 0], stretch: [1, 1.15, 1], color: PAINT.signalOrange },
    { shape: prism(10, 5.08, 1.3), at: [0, 0, 0], color: PAINT.white },
    { shape: cone(8, 2.4, 3), at: [0, -6.4, 0], tiltDegrees: [180, 0, 0], color: PAINT.warningRed },
    { shape: box(1.6, 1.4, 1.6), at: [0, -9.2, 0], color: PAINT.darkSlate },
  ],
};

const DRONE: TargetKind = {
  label: "RAIDER",
  hitPoints: 3,
  hitRadiusMeters: 5.5,
  hitCenterHeightMeters: 0,
  score: 250,
  burst: "airframeKill",
  parts: [
    { shape: prism(6, 0.55, 5.2), at: [0, 0, 0], tiltDegrees: [90, 0, 0], color: PAINT.gunmetal },
    { shape: cone(6, 0.55, 1.6), at: [0, 0, 3.4], tiltDegrees: [90, 0, 0], color: PAINT.warningRed },
    // a three-sided prism lying flat is the delta wing, apex forward
    { shape: prism(3, 3.4, 0.16), at: [0, 0, -0.6], stretch: [1.5, 1, 1], color: PAINT.slate },
    { shape: box(0.12, 1.3, 1.6), at: [4.3, 0.4, -2.3], mirrored: true, color: PAINT.warningRed },
    { shape: prism(6, 0.4, 1.4), at: [0, 0.6, -2.5], tiltDegrees: [90, 0, 0], color: PAINT.darkSlate },
    { shape: ball(0.32), at: [0, 0.6, -3.3], color: PAINT.exhaust, role: "glow" },
  ],
};

const GUNBOAT: TargetKind = {
  label: "GUNBOAT",
  hitPoints: 12,
  hitRadiusMeters: 7.5,
  hitCenterHeightMeters: 1.6,
  score: 400,
  burst: "airframeKill",
  afloat: true,
  parts: [
    { shape: box(4.4, 2.2, 13), at: [0, 0.6, -0.5], color: PAINT.slate },
    { shape: prism(3, 2.54, 2.2), at: [0, 0.6, 7.27], color: PAINT.slate },
    { shape: box(4.5, 0.25, 13), at: [0, 1.75, -0.5], color: PAINT.deckRed },
    { shape: box(3, 2.2, 4), at: [0, 2.9, -1.5], color: PAINT.cabinGray },
    { shape: box(3.06, 0.6, 2.6), at: [0, 3.3, -0.7], color: PAINT.glass },
    { shape: prism(4, 0.12, 3.6), at: [0, 5.8, -2.6], color: PAINT.darkSlate },
    { shape: box(1.8, 0.25, 0.3), at: [0, 7.2, -2.6], color: PAINT.darkSlate },
    { shape: box(1, 0.8, 1), at: [0, 2.25, 3.4], color: PAINT.gunmetal },
    { shape: prism(5, 0.1, 2.4), at: [0, 2.6, 4.7], tiltDegrees: [80, 0, 0], color: PAINT.gunmetal },
  ],
};

export const TARGET_KINDS = { balloon: BALLOON, drone: DRONE, gunboat: GUNBOAT };
