export default class Health {
  private remaining: number;

  constructor(public readonly maximum: number) {
    this.remaining = maximum;
  }

  public get value(): number {
    return this.remaining;
  }

  /** 1 at full, 0 at dead. */
  public get fraction(): number {
    return this.remaining / this.maximum;
  }

  public get isAlive(): boolean {
    return this.remaining > 0;
  }

  /** True only on the blow that killed it. */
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
