import type Cylinder from "./Cylinder";
import type { LocationId } from "./LevelDefinition";

export type RackKind =
  | "wardRack"
  | "storeRack"
  | "centralFullRack"
  | "centralReturnRack"
  | "truckBed";
export type HolderKind = RackKind | "cart";

/**
 * A row of slots under one reader. In the first version a cylinder is always
 * in some holder's slot, which is what lets a reader count a delivery with no
 * "delivered" button.
 */
export default class Holder<Kind extends HolderKind = HolderKind> {
  private readonly slots: Array<Cylinder | undefined>;

  constructor(
    public readonly id: string,
    public readonly kind: Kind,
    slotCount: number,
    /** The location whose reader covers these slots; the cart and the truck bed have their own. */
    public readonly locationId?: LocationId
  ) {
    this.slots = new Array<Cylinder | undefined>(slotCount).fill(undefined);
  }

  public get slotCount(): number {
    return this.slots.length;
  }

  public get cylinders(): Cylinder[] {
    return this.slots.filter((cylinder): cylinder is Cylinder => cylinder !== undefined);
  }

  public get hasFreeSlot(): boolean {
    return this.slots.includes(undefined);
  }

  public cylinderAt(slotIndex: number): Cylinder | undefined {
    return this.slots[slotIndex];
  }

  public put(cylinder: Cylinder): void {
    const freeSlot = this.slots.indexOf(undefined);
    if (freeSlot === -1) {
      throw new Error(`No free slot in ${this.id}`);
    }
    this.slots[freeSlot] = cylinder;
  }

  public remove(cylinder: Cylinder): void {
    const slot = this.slots.indexOf(cylinder);
    if (slot !== -1) {
      this.slots[slot] = undefined;
    }
  }

  public removeAll(): Cylinder[] {
    const removed = this.cylinders;
    this.slots.fill(undefined);
    return removed;
  }
}
