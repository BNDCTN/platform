import * as THREE from "three";
import LowPolyObject from "@/core/lowpoly/LowPolyObject";
import { SUPPLIER_TRUCK, TRUCK_BED, truckBedSlot } from "@/game/logistics/models/truck";
import type FloorClock from "./FloorClock";
import { ROOMS, Rect } from "./layout";

/** The tailgate stops just short of the ramp's curb, on the line of the ramp's door. */
const TAILGATE_GAP_METERS = 0.35;
const PARKED = {
  x: ROOMS.ramp.minX - TAILGATE_GAP_METERS - TRUCK_BED.lengthMeters / 2,
  z: (ROOMS.ramp.minZ + ROOMS.ramp.maxZ) / 2,
};
/** The cab's middle is this far west of the bed's, and its roof beacon ends this high. */
const CAB = { westOfBedMiddleMeters: 3.4, beaconTopMeters: 2.12, clearOfBeaconMeters: 0.25 };
/** Where the truck's sign is pinned, whether the truck has come yet or not. */
export const OVER_THE_PARKED_CAB = {
  x: PARKED.x - CAB.westOfBedMiddleMeters,
  y: CAB.beaconTopMeters + CAB.clearOfBeaconMeters,
  z: PARKED.z,
};
/** Out of sight of the following camera, which sees about 15 m to either side. */
const AWAY_X_METERS = PARKED.x - 26;
/** A yard crawl: about 30 km/h at most, reached and shed gently. */
const TOP_SPEED_MPS = 9;
const ACCELERATION_MPS2 = 6;
/** Speed falls off with the distance left over this long, which is what makes the stop soft. */
const BRAKING_SECONDS = 0.6;
/** The roof beacon turns over about once a second for as long as the truck is in the yard. */
const BEACON_PULSES_PER_SECOND = 1.1;
const BEACON_DIMMEST = 0.3;

/**
 * Only looks and a place for the bed's slots: the schedule and the bed's
 * contents belong to the accounting model. It stands outside the curb, so it
 * needs no body.
 */
export default class SupplierTruck extends LowPolyObject {
  private wantedX = AWAY_X_METERS;
  private speedMps = 0;
  private beaconSeconds = 0;

  constructor(private readonly clock: FloorClock) {
    super();
  }

  public init(): void {
    this.object3d.add(this.assemble(SUPPLIER_TRUCK).root);
    this.object3d.position.set(AWAY_X_METERS, 0, PARKED.z);
  }

  public update(deltaSeconds: number): void {
    if (this.clock.isStopped) {
      return;
    }
    this.beaconSeconds += deltaSeconds;
    const pulse = 0.5 + 0.5 * Math.sin(this.beaconSeconds * BEACON_PULSES_PER_SECOND * Math.PI * 2);
    this.glow.color.setScalar(BEACON_DIMMEST + (1 - BEACON_DIMMEST) * pulse);

    const position = this.object3d.position;
    const distanceLeft = this.wantedX - position.x;
    const brakingSpeed = Math.abs(distanceLeft) / BRAKING_SECONDS;
    this.speedMps = Math.min(
      TOP_SPEED_MPS,
      brakingSpeed,
      this.speedMps + ACCELERATION_MPS2 * deltaSeconds
    );
    position.x += Math.sign(distanceLeft) * this.speedMps * deltaSeconds;
  }

  public setAtRamp(isAtRamp: boolean): void {
    this.wantedX = isAtRamp ? PARKED.x : AWAY_X_METERS;
  }

  public bedSlotPosition(slotIndex: number, target: THREE.Vector3): THREE.Vector3 {
    return target.set(...truckBedSlot(slotIndex)).add(this.object3d.position);
  }

  /** Moves with the truck, so the bed cannot be reached before it has backed up to the ramp. */
  public get bedFootprint(): Rect {
    const { x, z } = this.object3d.position;
    return {
      minX: x - TRUCK_BED.lengthMeters / 2,
      maxX: x + TRUCK_BED.lengthMeters / 2,
      minZ: z - TRUCK_BED.widthMeters / 2,
      maxZ: z + TRUCK_BED.widthMeters / 2,
    };
  }
}
