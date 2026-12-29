import { RULES } from "./rules";

export type CylinderState = "full" | "inUse" | "empty";

/**
 * Carries no status and no place of its own: its state follows from the
 * pressure, and where it is follows from which holder has it.
 */
export default class Cylinder {
  constructor(
    public readonly id: number,
    public pressureBar: number,
    /** False for a supplier's cylinder that no hospital reader has seen yet. */
    public isInHospitalAccounting: boolean
  ) {}

  public get state(): CylinderState {
    if (this.pressureBar >= RULES.fitFullFromBar) {
      return "full";
    }
    return this.pressureBar <= RULES.emptyUpToBar ? "empty" : "inUse";
  }

  public get fractionFull(): number {
    return this.pressureBar / RULES.newCylinderPressureBar;
  }

  public draw(bar: number): void {
    this.pressureBar = Math.max(RULES.emptyUpToBar, this.pressureBar - bar);
  }
}
