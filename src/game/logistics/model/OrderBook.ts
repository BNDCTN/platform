import type Cylinder from "./Cylinder";
import type { LocationId } from "./LevelDefinition";
import { RULES } from "./rules";

export type OrderKind = "call" | "deliver" | "collect";

interface Order {
  kind: OrderKind;
  locationId: LocationId;
  openedAtSeconds: number;
  closedAtSeconds?: number;
}

interface CollectOrder extends Order {
  kind: "collect";
  cylinderId: number;
}

interface CallOrder extends Order {
  kind: "call";
  /** A call wants a cylinder the ward did not already have, so these cannot answer it. */
  cylinderIdsPresentAtCall: ReadonlySet<number>;
}

/** One line of the order list. Collect orders of one location share a line. */
export interface OrderRow {
  kind: OrderKind;
  locationId: LocationId;
  quantity: number;
  /** Negative once overdue; absent for an order with no deadline. */
  secondsLeft?: number;
}

export interface CallOutcomes {
  onTime: number;
  late: number;
  unanswered: number;
}

const DEADLINE_SECONDS: Partial<Record<OrderKind, number>> = {
  deliver: RULES.deliverDeadlineSeconds,
  call: RULES.callDeadlineSeconds,
};

/**
 * Orders are never placed by hand: a stock that fell under its minimum, a
 * cylinder that ran empty and a scheduled call each raise one, and the readers
 * close it.
 */
export default class OrderBook {
  private readonly deliveries: Order[] = [];
  private readonly collections: CollectOrder[] = [];
  private readonly calls: CallOrder[] = [];

  /** One deliver order per location; returns true when this opened it. */
  public trackStock(locationId: LocationId, isBelowMinimum: boolean, nowSeconds: number): boolean {
    const open = this.deliveries.find((order) => order.locationId === locationId && isOpen(order));
    if (isBelowMinimum && !open) {
      this.deliveries.push({ kind: "deliver", locationId, openedAtSeconds: nowSeconds });
      return true;
    }
    if (!isBelowMinimum && open) {
      open.closedAtSeconds = nowSeconds;
    }
    return false;
  }

  public openCollection(locationId: LocationId, cylinder: Cylinder, nowSeconds: number): void {
    this.collections.push({
      kind: "collect",
      locationId,
      cylinderId: cylinder.id,
      openedAtSeconds: nowSeconds,
    });
  }

  public closeCollectionOf(cylinder: Cylinder, nowSeconds: number): void {
    const open = this.collections.find((order) => order.cylinderId === cylinder.id && isOpen(order));
    if (open) {
      open.closedAtSeconds = nowSeconds;
    }
  }

  public openCall(locationId: LocationId, present: readonly Cylinder[], nowSeconds: number): void {
    this.calls.push({
      kind: "call",
      locationId,
      openedAtSeconds: nowSeconds,
      cylinderIdsPresentAtCall: new Set(present.map((cylinder) => cylinder.id)),
    });
  }

  /**
   * One delivered cylinder answers one call, the oldest it can. Returns
   * whether it did, and whether that was inside the deadline.
   */
  public answerCall(
    locationId: LocationId,
    delivered: Cylinder,
    nowSeconds: number
  ): { onTime: boolean } | undefined {
    const call = this.calls.find(
      (order) =>
        order.locationId === locationId &&
        isOpen(order) &&
        !order.cylinderIdsPresentAtCall.has(delivered.id)
    );
    if (!call) {
      return undefined;
    }
    call.closedAtSeconds = nowSeconds;
    return { onTime: nowSeconds - call.openedAtSeconds <= RULES.callDeadlineSeconds };
  }

  public hasOpenCall(locationId: LocationId): boolean {
    return this.calls.some((order) => order.locationId === locationId && isOpen(order));
  }

  /** Soonest deadline first; orders with no deadline last. */
  public openRows(nowSeconds: number, shortfallOf: (id: LocationId) => number): OrderRow[] {
    const dated: OrderRow[] = [...this.calls, ...this.deliveries].filter(isOpen).map((order) => ({
      kind: order.kind,
      locationId: order.locationId,
      quantity: order.kind === "deliver" ? shortfallOf(order.locationId) : 1,
      secondsLeft: (DEADLINE_SECONDS[order.kind] ?? 0) - (nowSeconds - order.openedAtSeconds),
    }));
    dated.sort((a, b) => (a.secondsLeft ?? 0) - (b.secondsLeft ?? 0));
    return [...dated, ...this.openCollectionRows()];
  }

  /**
   * Deliver orders that stayed open past the deadline, closed late or still
   * open now. Closing one on time earns nothing: otherwise letting a ward run
   * short and then rescuing it would pay.
   */
  public lateDeliveries(nowSeconds: number): number {
    return this.deliveries.filter(
      (order) =>
        (order.closedAtSeconds ?? nowSeconds) - order.openedAtSeconds > RULES.deliverDeadlineSeconds
    ).length;
  }

  public get callOutcomes(): CallOutcomes {
    const answered = this.calls.filter((order) => !isOpen(order));
    const onTime = answered.filter(
      (order) => durationOf(order) <= RULES.callDeadlineSeconds
    ).length;
    return {
      onTime,
      late: answered.length - onTime,
      unanswered: this.calls.length - answered.length,
    };
  }

  /** From raised to closed, over the orders of a kind that were closed at all. */
  public meanSecondsToClose(kind: OrderKind): number | undefined {
    const closed = this.ordersOf(kind).filter((order) => !isOpen(order));
    if (closed.length === 0) {
      return undefined;
    }
    return closed.reduce((sum, order) => sum + durationOf(order), 0) / closed.length;
  }

  private ordersOf(kind: OrderKind): readonly Order[] {
    const byKind: Record<OrderKind, readonly Order[]> = {
      call: this.calls,
      deliver: this.deliveries,
      collect: this.collections,
    };
    return byKind[kind];
  }

  private openCollectionRows(): OrderRow[] {
    const countByLocation = new Map<LocationId, number>();
    this.collections.filter(isOpen).forEach((order) => {
      countByLocation.set(order.locationId, (countByLocation.get(order.locationId) ?? 0) + 1);
    });
    return [...countByLocation].map(([locationId, quantity]) => ({
      kind: "collect",
      locationId,
      quantity,
    }));
  }
}

function isOpen(order: Order): boolean {
  return order.closedAtSeconds === undefined;
}

function durationOf(order: Order): number {
  return (order.closedAtSeconds ?? order.openedAtSeconds) - order.openedAtSeconds;
}
