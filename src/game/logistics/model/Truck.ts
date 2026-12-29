import type Cylinder from "./Cylinder";
import Holder from "./Holder";
import type { TruckVisit } from "./LevelDefinition";
import { RULES } from "./rules";

export type TruckEvent = "truckArrived" | "truckLeavingSoon" | "truckLeft";

export const TRUCK_BED_ID = "truckBed";

/**
 * The supplier's truck keeps to the level's schedule whatever the player does.
 * Its bed has a reader of its own, so a cylinder stays accounted for until the
 * truck drives off with it.
 */
export default class Truck {
  /** Present only while the truck stands at the ramp. */
  public bed?: Holder<"truckBed">;
  public shippedEmpties = 0;
  /** Pressure above empty that went back to the supplier in the hospital's own cylinders. */
  public gasLostBar = 0;

  private nextVisitIndex = 0;
  private hasWarnedOfLeaving = false;

  constructor(
    private readonly visits: readonly TruckVisit[],
    private readonly supplyFullCylinder: () => Cylinder
  ) {}

  public advance(nowSeconds: number): TruckEvent[] {
    const visit = this.visits[this.nextVisitIndex];
    if (!visit) {
      return [];
    }
    const events: TruckEvent[] = [];
    if (!this.bed && nowSeconds >= visit.arrivesAtSeconds) {
      this.arrive(visit);
      events.push("truckArrived");
    }
    const warnAtSeconds = visit.departsAtSeconds - RULES.truckLeavingWarningSeconds;
    if (this.bed && !this.hasWarnedOfLeaving && nowSeconds >= warnAtSeconds) {
      this.hasWarnedOfLeaving = true;
      events.push("truckLeavingSoon");
    }
    if (this.bed && nowSeconds >= visit.departsAtSeconds) {
      this.leave();
      events.push("truckLeft");
    }
    return events;
  }

  public secondsUntilDeparture(nowSeconds: number): number | undefined {
    const visit = this.visits[this.nextVisitIndex];
    return this.bed && visit ? visit.departsAtSeconds - nowSeconds : undefined;
  }

  public secondsUntilArrival(nowSeconds: number): number | undefined {
    const visit = this.visits[this.nextVisitIndex];
    return !this.bed && visit ? visit.arrivesAtSeconds - nowSeconds : undefined;
  }

  private arrive(visit: TruckVisit): void {
    this.bed = new Holder(TRUCK_BED_ID, "truckBed", RULES.truckBedSlots);
    for (let supplied = 0; supplied < visit.fullCylinders; supplied += 1) {
      this.bed.put(this.supplyFullCylinder());
    }
  }

  /**
   * Whatever stands in the bed leaves the accounting. The supplier's own
   * cylinders that were never unloaded go back free of charge.
   */
  private leave(): void {
    const leaving = this.bed?.removeAll() ?? [];
    leaving
      .filter((cylinder) => cylinder.isInHospitalAccounting)
      .forEach((cylinder) => {
        if (cylinder.state === "empty") {
          this.shippedEmpties += 1;
        } else {
          this.gasLostBar += cylinder.pressureBar - RULES.emptyUpToBar;
        }
      });
    this.bed = undefined;
    this.hasWarnedOfLeaving = false;
    this.nextVisitIndex += 1;
  }
}
