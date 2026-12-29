import type Cylinder from "./Cylinder";
import type Holder from "./Holder";
import type { RackKind } from "./Holder";
import type { LocationDefinition, LocationId } from "./LevelDefinition";
import { RULES } from "./rules";

/** A room under one reader: every cylinder on its racks is in its zone. */
export default class Location {
  public secondsInNorm = 0;

  constructor(
    public readonly definition: LocationDefinition,
    public readonly racks: ReadonlyArray<Holder<RackKind>>
  ) {}

  public get id(): LocationId {
    return this.definition.id;
  }

  public get cylinders(): Cylinder[] {
    return this.racks.flatMap((rack) => rack.cylinders);
  }

  /** Only fit full cylinders count; one that a post has opened drops out within seconds. */
  public get stock(): number {
    return this.cylinders.filter((cylinder) => cylinder.state === "full").length;
  }

  public get isHeldToMinimum(): boolean {
    return this.definition.norm.min > 0;
  }

  public get shortfall(): number {
    return Math.max(0, this.definition.norm.min - this.stock);
  }

  public get surplus(): number {
    return Math.max(0, this.stock - this.definition.norm.max);
  }

  /** The share of the beds that are taken. */
  public get occupancy(): number {
    const { beds, patients } = this.definition;
    return beds === 0 ? 0 : patients / beds;
  }

  /**
   * Each post draws from one cylinder, lowest pressure first, so an opened
   * cylinder is finished before a full one is started. Which cylinder is in
   * use follows from the pressures alone; there is no "connected" flag.
   * Returns the cylinders this step ran empty.
   */
  public consume(deltaSeconds: number): Cylinder[] {
    const inUse = this.cylinders
      .filter((cylinder) => cylinder.state !== "empty")
      .sort((a, b) => a.pressureBar - b.pressureBar)
      .slice(0, this.definition.consumptionPosts);

    const drawnBar = RULES.postDrainBarPerSecond * this.occupancy * deltaSeconds;
    inUse.forEach((cylinder) => cylinder.draw(drawnBar));
    return inUse.filter((cylinder) => cylinder.state === "empty");
  }
}
