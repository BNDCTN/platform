import Cylinder from "./Cylinder";
import type { CylinderState } from "./Cylinder";
import Holder from "./Holder";
import type { RackKind } from "./Holder";
import Location from "./Location";
import OrderBook from "./OrderBook";
import type { OrderKind, OrderRow } from "./OrderBook";
import Truck from "./Truck";
import { planHandling } from "./handling";
import type { HandlingPlan, HandlingRequest } from "./handling";
import { scoreShift } from "./scoring";
import type { ShiftCounts, ShiftReport } from "./scoring";
import type {
  LevelDefinition,
  LocationDefinition,
  LocationId,
  LocationKind,
} from "./LevelDefinition";
import { RULES } from "./rules";

export const CART_ID = "cart";
export const CENTRAL_RETURN_RACK_ID = "central.return";

export type ShiftEvent =
  | { type: "truckArrived" | "truckLeavingSoon" | "truckLeft" }
  | { type: "callOpened"; locationId: LocationId }
  | { type: "callAnswered"; locationId: LocationId; onTime: boolean }
  | { type: "stockFellBelowMinimum"; locationId: LocationId }
  /** A reader saw a cylinder arrive in, or leave, this holder. */
  | { type: "read"; holderId: string };

export type CylinderTally = Record<CylinderState, number> & { total: number };

const MAIN_RACK_KIND: Record<LocationKind, RackKind> = {
  centralStore: "centralFullRack",
  ward: "wardRack",
  departmentStore: "storeRack",
};

const ORDER_KINDS: readonly OrderKind[] = ["call", "deliver", "collect"];

/**
 * The accounting of one shift, with no graphics in it: cylinders, the holders
 * they stand in, consumption, orders, the truck and the score. It can be run
 * headless to check a level's balance.
 */
export default class ShiftModel {
  public readonly cart = new Holder(CART_ID, "cart", RULES.cartSlots);
  public readonly orders = new OrderBook();
  public readonly locations: readonly Location[];
  public readonly truck: Truck;

  private elapsed = 0;
  private nextCylinderId = 1;
  private nextCallIndex = 0;
  private readonly pendingEvents: ShiftEvent[] = [];

  constructor(public readonly level: LevelDefinition) {
    this.locations = level.locations.map((definition) => this.stockLocation(definition));
    this.truck = new Truck(level.truckVisits, () =>
      this.newCylinder(RULES.newCylinderPressureBar, false)
    );
  }

  public get elapsedSeconds(): number {
    return this.elapsed;
  }

  public get secondsLeft(): number {
    return this.level.durationSeconds - this.elapsed;
  }

  public get isOver(): boolean {
    return this.secondsLeft <= 0;
  }

  /** Every rack the logist can reach right now; the truck bed only while it is at the ramp. */
  public get racks(): Array<Holder<RackKind>> {
    const fixed = this.locations.flatMap((location) => location.racks);
    return this.truck.bed ? [...fixed, this.truck.bed] : fixed;
  }

  public location(id: LocationId): Location | undefined {
    return this.locations.find((location) => location.id === id);
  }

  public advance(deltaSeconds: number): void {
    const step = Math.min(deltaSeconds, this.secondsLeft);
    if (step <= 0) {
      return;
    }
    this.elapsed += step;
    this.truck.advance(this.elapsed).forEach((type) => this.pendingEvents.push({ type }));
    this.openScheduledCalls();
    this.locations.forEach((location) => this.runLocation(location, step));
  }

  public planHandling(request: HandlingRequest): HandlingPlan | undefined {
    const rack = this.racks.find((candidate) => candidate.id === request.rackId);
    return rack && planHandling(request, rack, this.cart);
  }

  /** Moves one cylinder between the cart and a rack. False when the plan had an obstacle. */
  public handle(request: HandlingRequest): boolean {
    const rack = this.racks.find((candidate) => candidate.id === request.rackId);
    if (!rack) {
      return false;
    }
    const { cylinder, obstacle } = planHandling(request, rack, this.cart);
    if (!cylinder || obstacle) {
      return false;
    }
    if (request.direction === "put") {
      this.cart.remove(cylinder);
      rack.put(cylinder);
      this.onCylinderPlaced(cylinder, rack);
    } else {
      rack.remove(cylinder);
      this.cart.put(cylinder);
      // the cart's reader is what brings a supplier's cylinder into the accounting
      cylinder.isInHospitalAccounting = true;
    }
    this.pendingEvents.push({ type: "read", holderId: rack.id }, { type: "read", holderId: CART_ID });
    return true;
  }

  public openOrderRows(): OrderRow[] {
    return this.orders.openRows(this.elapsed, (id) => this.location(id)?.shortfall ?? 0);
  }

  /** Cylinders the hospital accounts for; a supplier's unread ones are not among them. */
  public tally(): CylinderTally {
    const tally: CylinderTally = { total: 0, full: 0, inUse: 0, empty: 0 };
    [this.cart, ...this.racks]
      .flatMap((holder) => holder.cylinders)
      .filter((cylinder) => cylinder.isInHospitalAccounting)
      .forEach((cylinder) => {
        tally.total += 1;
        tally[cylinder.state] += 1;
      });
    return tally;
  }

  public report(): ShiftReport {
    const meanSecondsToClose = Object.fromEntries(
      ORDER_KINDS.map((kind) => [kind, this.orders.meanSecondsToClose(kind)])
    );
    return scoreShift(this.counts(), this.level, meanSecondsToClose);
  }

  /** What happened since the last call, oldest first. */
  public takeEvents(): ShiftEvent[] {
    return this.pendingEvents.splice(0);
  }

  private counts(): ShiftCounts {
    const scored = this.locations.filter((location) => location.isHeldToMinimum);
    const returnRack = this.racks.find((rack) => rack.kind === "centralReturnRack");
    const calls = this.orders.callOutcomes;
    return {
      secondsInNorm: sum(scored.map((location) => location.secondsInNorm)),
      lateDeliveries: this.orders.lateDeliveries(this.elapsed),
      surplusFull: sum(scored.map((location) => location.surplus)),
      shippedEmpties: this.truck.shippedEmpties,
      returnedEmpties:
        returnRack?.cylinders.filter((cylinder) => cylinder.state === "empty").length ?? 0,
      gasLostBar: this.truck.gasLostBar,
      callsOnTime: calls.onTime,
      callsLate: calls.late,
      callsUnanswered: calls.unanswered,
    };
  }

  private stockLocation(definition: LocationDefinition): Location {
    const mainRack = new Holder(
      definition.id,
      MAIN_RACK_KIND[definition.kind],
      definition.rackSlots,
      definition.id
    );
    definition.startingOpenedCylindersBar.forEach((pressureBar) =>
      mainRack.put(this.newCylinder(pressureBar, true))
    );
    for (let placed = 0; placed < definition.startingFullCylinders; placed += 1) {
      mainRack.put(this.newCylinder(RULES.newCylinderPressureBar, true));
    }

    const racks: Array<Holder<RackKind>> = [mainRack];
    if (definition.returnRackSlots) {
      racks.push(
        new Holder(
          CENTRAL_RETURN_RACK_ID,
          "centralReturnRack",
          definition.returnRackSlots,
          definition.id
        )
      );
    }
    return new Location(definition, racks);
  }

  private newCylinder(pressureBar: number, isInHospitalAccounting: boolean): Cylinder {
    const cylinder = new Cylinder(this.nextCylinderId, pressureBar, isInHospitalAccounting);
    this.nextCylinderId += 1;
    return cylinder;
  }

  private openScheduledCalls(): void {
    const { calls } = this.level;
    while (
      this.nextCallIndex < calls.length &&
      calls[this.nextCallIndex].atSeconds <= this.elapsed
    ) {
      const { locationId } = calls[this.nextCallIndex];
      this.nextCallIndex += 1;
      const location = this.location(locationId);
      if (location) {
        this.orders.openCall(locationId, location.cylinders, this.elapsed);
        this.pendingEvents.push({ type: "callOpened", locationId });
      }
    }
  }

  private runLocation(location: Location, deltaSeconds: number): void {
    const ranEmpty = location.consume(deltaSeconds);
    if (this.level.collectsEmpties) {
      ranEmpty.forEach((cylinder) =>
        this.orders.openCollection(location.id, cylinder, this.elapsed)
      );
    }
    if (!location.isHeldToMinimum) {
      return;
    }
    const isBelowMinimum = location.shortfall > 0;
    if (!isBelowMinimum) {
      location.secondsInNorm += deltaSeconds;
    }
    if (this.orders.trackStock(location.id, isBelowMinimum, this.elapsed)) {
      this.pendingEvents.push({ type: "stockFellBelowMinimum", locationId: location.id });
    }
  }

  /** What a rack's reader makes of a cylinder that has just been stood on it. */
  private onCylinderPlaced(cylinder: Cylinder, rack: Holder<RackKind>): void {
    if (rack.kind !== "truckBed") {
      cylinder.isInHospitalAccounting = true;
    }
    if (rack.kind === "centralReturnRack" || rack.kind === "truckBed") {
      this.orders.closeCollectionOf(cylinder, this.elapsed);
    }
    if (rack.locationId && cylinder.state === "full") {
      const answered = this.orders.answerCall(rack.locationId, cylinder, this.elapsed);
      if (answered) {
        this.pendingEvents.push({
          type: "callAnswered",
          locationId: rack.locationId,
          onTime: answered.onTime,
        });
      }
    }
  }
}

function sum(values: readonly number[]): number {
  return values.reduce((total, value) => total + value, 0);
}
