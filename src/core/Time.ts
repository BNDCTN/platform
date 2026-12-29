export default class Time {
  public static readonly FIXED_STEP_SECONDS = 1 / 60;
  // caps stall frames (tab switch, breakpoint) so one giant delta cannot blow up the simulation
  private static readonly MAX_FRAME_DELTA_SECONDS = 0.1;

  public deltaSeconds = 0;

  private lastFrameMs?: number;
  private accumulatorSeconds = 0;

  public advance(nowMs: number): void {
    if (this.lastFrameMs === undefined) {
      this.lastFrameMs = nowMs;
    }
    this.deltaSeconds = Math.min(
      (nowMs - this.lastFrameMs) / 1000,
      Time.MAX_FRAME_DELTA_SECONDS
    );
    this.lastFrameMs = nowMs;
    this.accumulatorSeconds += this.deltaSeconds;
  }

  public consumeFixedStep(): boolean {
    if (this.accumulatorSeconds < Time.FIXED_STEP_SECONDS) {
      return false;
    }
    this.accumulatorSeconds -= Time.FIXED_STEP_SECONDS;
    return true;
  }
}
