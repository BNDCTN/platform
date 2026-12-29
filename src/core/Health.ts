/**
 * Hit points as something an entity owns, not a base class it extends: an
 * entity can then have several (shield and hull) or none, and this stays
 * testable on its own.
 */
export default class Health {
  private remaining: number;

  constructor(public readonly maximum: number) {
    this.remaining = maximum;
  }

  public get value(): number {
    return this.remaining;
  }

  /** 1 at full, 0 at dead - for tinting, bars and thresholds. */
  public get fraction(): number {
    return this.remaining / this.maximum;
  }

  public get isAlive(): boolean {
    return this.remaining > 0;
  }

  /** True only on the blow that killed it, so a caller can react exactly once. */
  public damage(amount: number): boolean {
    if (!this.isAlive) {
      return false;
    }
    this.remaining = Math.max(0, this.remaining - amount);
    return !this.isAlive;
  }

  public restore(): void {
    this.remaining = this.maximum;
  }
}
