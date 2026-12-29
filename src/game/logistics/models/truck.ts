import { Part, Triple, box, prism } from "@/core/lowpoly/lowPoly";
import { SLOT_PITCH_METERS } from "@/game/logistics/constants";

/** Exported for the truck's picture in the menus, which is painted the same. */
export const TRUCK_PAINT = {
  cab: 0x3f7fb5,
  cabBand: 0x2f6696,
  lampGlass: 0xf4f1e2,
  /** Not amber: amber is a cylinder in use. */
  beacon: 0xbfe6ff,
  glass: 0xcfe9f7,
  chassis: 0x48545d,
  bed: 0x9aa6ad,
  tire: 0x2b3238,
};
const {
  cab: CAB_PAINT,
  cabBand: CAB_BAND,
  lampGlass: LAMP_GLASS,
  beacon: BEACON,
  glass: GLASS,
  chassis: CHASSIS,
  bed: BED_PAINT,
  tire: TIRE,
} = TRUCK_PAINT;

export const TRUCK_BED = {
  lengthMeters: 4.4,
  widthMeters: 1.8,
  floorTopMeters: 0.5,
  slotsPerRow: 8,
};

const BED_HALF_LENGTH = TRUCK_BED.lengthMeters / 2;
const BED_HALF_WIDTH = TRUCK_BED.widthMeters / 2;
const WHEEL_TRACK_Z_METERS = BED_HALF_WIDTH + 0.06;
const WHEEL_AXLES_X_METERS = [-3.4, 0.1, 1.3];

const BOTH_SIDES = [-1, 1];

const wheel = (x: number, z: number): Part => ({
  shape: prism(10, 0.4, 0.3),
  at: [x, 0.4, z],
  color: TIRE,
  tiltDegrees: [90, 0, 0],
});

/**
 * The supplier's truck, drawn where it stands: cab to the west, tailgate to
 * the east against the ramp. The origin is on the ground under the middle of
 * the bed.
 */
export const SUPPLIER_TRUCK: readonly Part[] = [
  { shape: box(6.6, 0.2, 1.2), at: [-1.1, 0.3, 0], color: CHASSIS },
  { shape: box(TRUCK_BED.lengthMeters, 0.1, TRUCK_BED.widthMeters), at: [0, TRUCK_BED.floorTopMeters - 0.05, 0], color: BED_PAINT },
  { shape: box(TRUCK_BED.lengthMeters, 0.22, 0.08), at: [0, TRUCK_BED.floorTopMeters + 0.11, -BED_HALF_WIDTH], color: CHASSIS },
  { shape: box(TRUCK_BED.lengthMeters, 0.22, 0.08), at: [0, TRUCK_BED.floorTopMeters + 0.11, BED_HALF_WIDTH], color: CHASSIS },
  { shape: box(0.08, 0.6, TRUCK_BED.widthMeters), at: [-BED_HALF_LENGTH, TRUCK_BED.floorTopMeters + 0.3, 0], color: CHASSIS },
  { shape: box(1.8, 1.6, 1.9), at: [-3.4, 1.2, 0], color: CAB_PAINT },
  { shape: box(0.06, 0.6, 1.5), at: [-4.31, 1.55, 0], color: GLASS },
  ...BOTH_SIDES.flatMap((side): Part[] => [
    { shape: box(0.9, 0.5, 0.04), at: [-3.6, 1.55, side * 0.96], color: GLASS },
    { shape: box(0.08, 0.3, 0.12), at: [-4, 1.6, side * 1.06], color: CHASSIS },
    { shape: box(0.05, 0.16, 0.3), at: [-4.32, 0.78, side * 0.65], color: LAMP_GLASS },
    { shape: box(1.9, 0.06, 0.36), at: [0.7, 0.86, side * (BED_HALF_WIDTH + 0.08)], color: CHASSIS },
  ]),
  { shape: box(1.82, 0.24, 1.92), at: [-3.4, 0.86, 0], color: CAB_BAND },
  { shape: box(0.2, 0.3, 2), at: [-4.38, 0.45, 0], color: CHASSIS },
  { shape: prism(6, 0.05, 1), at: [-2.42, 1.7, 0.82], color: CHASSIS },
  { shape: box(0.3, 0.12, 0.5), at: [-3.4, 2.06, 0], color: BEACON, role: "glow" },
  ...WHEEL_AXLES_X_METERS.flatMap((x) => [wheel(x, -WHEEL_TRACK_Z_METERS), wheel(x, WHEEL_TRACK_Z_METERS)]),
];

const BED_ROW_Z_METERS = [-SLOT_PITCH_METERS / 2, SLOT_PITCH_METERS / 2];
const NEAREST_TAILGATE_SLOT_X_METERS = BED_HALF_LENGTH - 0.45;

/** Slot 0 is the one nearest the tailgate, so the bed fills and empties from the ramp side. */
export function truckBedSlot(slotIndex: number): Triple {
  const column = slotIndex % TRUCK_BED.slotsPerRow;
  const row = Math.floor(slotIndex / TRUCK_BED.slotsPerRow);
  return [
    NEAREST_TAILGATE_SLOT_X_METERS - column * SLOT_PITCH_METERS,
    TRUCK_BED.floorTopMeters,
    BED_ROW_Z_METERS[row % BED_ROW_Z_METERS.length],
  ];
}
