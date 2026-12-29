/**
 * The whole first version hangs on this one table: meters, seconds and bar.
 * Each figure was balanced by simulating the three shifts, so changing one
 * means re-checking their star thresholds.
 */
export const RULES = {
  newCylinderPressureBar: 200,
  /** Only cylinders at or above this count toward a location's stock. */
  fitFullFromBar: 180,
  /** A post stops drawing here, so a spent cylinder still reads this much. */
  emptyUpToBar: 10,
  /** With every bed of the ward taken; a ward that is part full draws that part of it. */
  postDrainBarPerSecond: 2,
  cartSlots: 6,
  truckBedSlots: 16,
  handlingSecondsPerCylinder: 0.6,
  reachMeters: 2,
  logistSpeedMps: 2.5,
  deliverDeadlineSeconds: 45,
  callDeadlineSeconds: 40,
  truckLeavingWarningSeconds: 30,
} as const;
