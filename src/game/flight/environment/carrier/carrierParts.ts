import { Part, ball, box, cone, prism } from "@/core/lowpoly/lowPoly";
import type { Placement } from "@/core/lowpoly/LowPolyObject";
import { DECK_TOP_Y, ISLAND } from "@/game/flight/deckLayout";

const PAINT = {
  superstructure: 0x7d868e,
  superstructureDark: 0x5f676f,
  glass: 0x16222b,
  rigging: 0x8b9299,
  radome: 0xe9ebe6,
  gunmetal: 0x3b4046,
  tractorYellow: 0xe0b020,
  tire: 0x1c1d1f,
  beacon: 0xff3524,
  airframe: 0x8e979f,
  airframeDark: 0x4d545b,
  hangarShadow: 0x15181b,
};

export const ISLAND_CENTER_X = (ISLAND.sternX + ISLAND.bowX) / 2;
export const ISLAND_CENTER_Z = (ISLAND.portZ + ISLAND.starboardZ) / 2;
const ISLAND_LENGTH = ISLAND.bowX - ISLAND.sternX;
const ISLAND_WIDTH = ISLAND.starboardZ - ISLAND.portZ;

/**
 * The superstructure, in the ship's own axes rather than the part table's
 * usual ones: x runs fore and aft, z athwartships, the origin is the middle of
 * its footprint on the flight deck. `solid` tiers are what an airplane hits.
 */
export const ISLAND_PARTS: readonly Part[] = [
  { shape: box(ISLAND_LENGTH, 8, ISLAND_WIDTH), at: [0, 4, 0], color: PAINT.superstructure, role: "solid" },
  { shape: box(30, 5, 9.5), at: [1, 10.5, 0.3], color: PAINT.superstructureDark, role: "solid" },
  { shape: box(24, 4, ISLAND_WIDTH), at: [3, 15, 0], color: PAINT.superstructure, role: "solid" },
  { shape: box(24.3, 1.5, ISLAND_WIDTH + 0.3), at: [3, 15.7, 0], color: PAINT.glass },
  { shape: box(14, 3.5, 8.5), at: [5, 18.75, 0], color: PAINT.superstructure, role: "solid" },
  { shape: box(14.3, 1.2, 8.8), at: [5, 19.3, 0], color: PAINT.glass },
  { shape: box(6, 3, 4), at: [-7, 18.5, -4.6], color: PAINT.superstructure },
  { shape: box(6.3, 1.2, 4.3), at: [-7, 18.9, -4.6], color: PAINT.glass },
  { shape: box(7, 7, 6), at: [-12, 16.5, 0.6], color: PAINT.superstructureDark },
  { shape: prism(6, 1.1, 20, 0.5), at: [2, 30.5, 0], color: PAINT.rigging },
  { shape: box(4, 0.5, 4), at: [2, 27, 0], color: PAINT.rigging },
  { shape: box(0.5, 0.5, 13), at: [2, 34, 0], color: PAINT.rigging },
  { shape: box(0.4, 0.4, 8), at: [2, 37.5, 0], color: PAINT.rigging },
  { shape: prism(8, 1.6, 3), at: [-9, 21.5, 1], color: PAINT.superstructureDark },
  { shape: ball(2.6, 1), at: [-9, 24.6, 1], color: PAINT.radome },
  { shape: prism(4, 1.3, 12, 0.6), at: [-15, 26, 0], color: PAINT.rigging },
  { shape: ball(1.3, 1), at: [12, 21.6, 0], color: PAINT.radome },
];

export const BEACON_PARTS: readonly Part[] = [
  { shape: ball(0.7), at: [2, 41, 0], color: PAINT.beacon, role: "glow" },
];

export interface RadarDesign {
  /** Pivot, in the island's frame. */
  at: readonly [number, number, number];
  parts: readonly Part[];
  turnsPerMinute: number;
}

const radarBar = (width: number, height: number): readonly Part[] => [
  { shape: prism(5, 0.35, 1.6), at: [0, 0.8, 0], color: PAINT.gunmetal },
  { shape: box(width, height, 0.5), at: [0, 1.6 + height / 2, 0], tiltDegrees: [-8, 0, 0], color: PAINT.gunmetal },
];

export const RADARS: readonly RadarDesign[] = [
  { at: [-1, 20.5, 0], parts: radarBar(9, 3.2), turnsPerMinute: 9 },
  { at: [-15, 32, 0], parts: radarBar(4.5, 1.5), turnsPerMinute: 15 },
];

export const HULL_NUMBER = {
  text: "07",
  widthMeters: 9,
  heightMeters: 6,
  /** In the island's frame. */
  x: -11,
  y: 4.2,
  /** Just proud of the tier's side, so the two surfaces do not fight over depth. */
  outboardZ: ISLAND_WIDTH / 2 + 0.06,
};

const gunMountAt = (x: number, z: number): Part[] => [
  { shape: box(2.2, 1.4, 2.2), at: [x, DECK_TOP_Y + 0.7, z], color: PAINT.superstructureDark },
  { shape: prism(8, 0.85, 2.4), at: [x, DECK_TOP_Y + 2.6, z], color: PAINT.radome },
  { shape: ball(0.85), at: [x, DECK_TOP_Y + 3.8, z], color: PAINT.radome },
];

const hangarDoorAt = (x: number, side: 1 | -1): Part => ({
  shape: box(26, 7.5, 0.8),
  at: [x, 7.6, side * 20],
  color: PAINT.hangarShadow,
});

const tractorAt = (x: number, z: number): Part[] => [
  { shape: box(3.4, 0.9, 1.8), at: [x, DECK_TOP_Y + 0.75, z], color: PAINT.tractorYellow },
  { shape: box(1.1, 0.7, 1.5), at: [x - 0.8, DECK_TOP_Y + 1.5, z], color: PAINT.tractorYellow },
  { shape: box(2.8, 0.5, 2), at: [x, DECK_TOP_Y + 0.3, z], color: PAINT.tire },
];

/** In ship coordinates. */
export const DECK_FITTINGS: readonly Part[] = [
  ...gunMountAt(-100, 34.5),
  ...gunMountAt(42, 34.5),
  ...gunMountAt(-76, -37.5),
  ...gunMountAt(24, -37.5),
  hangarDoorAt(-83, 1),
  hangarDoorAt(21, 1),
  hangarDoorAt(-9, -1),
  ...tractorAt(-6, 22),
  ...tractorAt(-58, 24),
  ...tractorAt(8, -23),
  // the landing light array
  { shape: box(0.6, 2.6, 3.4), at: [-62, DECK_TOP_Y + 1.6, -38], color: PAINT.gunmetal },
  { shape: box(0.3, 0.5, 2.6), at: [-62.4, DECK_TOP_Y + 2.2, -38], color: 0x9dff6a, role: "glow" },
  { shape: box(0.3, 0.4, 0.5), at: [-62.4, DECK_TOP_Y + 1.6, -38], color: 0xffc94a, role: "glow" },
];

/** Nose toward +z, standing on its gear on y = 0. */
export const PARKED_JET_PARTS: readonly Part[] = [
  { shape: prism(6, 1, 13), at: [0, 1.9, 0], tiltDegrees: [90, 0, 0], color: PAINT.airframe },
  { shape: cone(6, 1, 4), at: [0, 1.9, 8.5], tiltDegrees: [90, 0, 0], color: PAINT.airframe },
  { shape: ball(0.9), at: [0, 2.7, 4.2], stretch: [0.85, 0.8, 2.2], color: PAINT.glass },
  { shape: prism(3, 4.6, 0.22), at: [0, 1.9, -1.5], stretch: [1.25, 1, 0.9], color: PAINT.airframe },
  { shape: box(0.2, 2.8, 2.6), at: [1.3, 3.5, -5.4], tiltDegrees: [0, 0, -18], mirrored: true, color: PAINT.airframe },
  { shape: box(3, 0.16, 2), at: [2.3, 1.9, -6], mirrored: true, color: PAINT.airframe },
  { shape: prism(6, 0.55, 1.2), at: [0.7, 1.9, -7], tiltDegrees: [90, 0, 0], mirrored: true, color: PAINT.airframeDark },
  { shape: box(0.3, 1, 0.3), at: [0, 0.5, 5], color: PAINT.airframeDark },
  { shape: box(0.3, 1, 0.3), at: [1.6, 0.5, -2], mirrored: true, color: PAINT.airframeDark },
];

export const PARKED_JET_BOUNDS = { width: 10, height: 4.5, length: 17 };

/** Noses toward the runway and a little forward, as deck crews spot them. */
const NOSE_INBOARD_FROM_STARBOARD_DEGREES = 150;
const NOSE_INBOARD_FROM_PORT_DEGREES = 30;

const parkedRow = (
  xs: readonly number[],
  z: number,
  turnDegrees: number
): Placement[] => xs.map((x) => ({ x, y: DECK_TOP_Y, z, turnDegrees }));

export const PARKED_JETS: readonly Placement[] = [
  ...parkedRow([-2, 12, 26, 40], 29.5, NOSE_INBOARD_FROM_STARBOARD_DEGREES),
  ...parkedRow([-96, -82, -68], 29.5, NOSE_INBOARD_FROM_STARBOARD_DEGREES),
  ...parkedRow([-66, -52, -38, -24, -10, 4, 18], -32, NOSE_INBOARD_FROM_PORT_DEGREES),
];
