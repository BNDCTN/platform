import type Cylinder from "./Cylinder";
import type { CylinderState } from "./Cylinder";
import type Holder from "./Holder";
import type { RackKind } from "./Holder";

export type HandlingDirection = "put" | "take";

/** What the plain keys move at each kind of rack; with the modifier they move anything else. */
export const USUAL_CYLINDER: Record<RackKind, Record<HandlingDirection, CylinderState>> = {
  wardRack: { put: "full", take: "empty" },
  storeRack: { put: "full", take: "full" },
  centralFullRack: { put: "full", take: "full" },
  centralReturnRack: { put: "empty", take: "empty" },
  truckBed: { put: "empty", take: "full" },
};

export interface HandlingRequest {
  direction: HandlingDirection;
  rackId: string;
  /** Move a cylinder the plain key would leave alone, lowest pressure first. */
  anyOtherCylinder: boolean;
}

export type HandlingObstacle = "nothingToMove" | "noFreeSlot";

export interface HandlingPlan {
  usualState: CylinderState;
  cylinder?: Cylinder;
  obstacle?: HandlingObstacle;
}

export function planHandling(
  request: HandlingRequest,
  rack: Holder<RackKind>,
  cart: Holder
): HandlingPlan {
  const { direction, anyOtherCylinder } = request;
  const [source, destination] = direction === "put" ? [cart, rack] : [rack, cart];
  const usualState = USUAL_CYLINDER[rack.kind][direction];

  const cylinder = source.cylinders
    .filter((candidate) => (candidate.state === usualState) !== anyOtherCylinder)
    .sort((a, b) => a.pressureBar - b.pressureBar)[0];

  if (!cylinder) {
    return { usualState, obstacle: "nothingToMove" };
  }
  if (!destination.hasFreeSlot) {
    return { usualState, cylinder, obstacle: "noFreeSlot" };
  }
  return { usualState, cylinder };
}
