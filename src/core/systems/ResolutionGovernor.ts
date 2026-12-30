/** Share of the page's pixels drawn along each axis; the browser stretches the picture to fit. */
const SCALE = { lowest: 0.5, highest: 1, step: 0.05, raiseBy: 0.1, largestDrop: 0.15 };
const SLOWEST_ACCEPTABLE_FRAME_SECONDS = 1 / 50;
/** What a lowered scale aims for, a little inside a 60 Hz display's own pace. */
const AIMED_FRAME_SECONDS = 1 / 58;
/** At least this fast and there may be room for more pixels. */
const UNHURRIED_FRAME_SECONDS = 1 / 57;
/** A tab that was hidden or a shader being compiled, not the pace of the scene. */
const STALLED_FRAME_SECONDS = 0.25;
const JUDGED_OVER = { seconds: 0.5, frames: 5 };
/** Frames right after a change are spent reallocating the drawing buffer. */
const SETTLING_SECONDS = 0.4;
/** The first frames of a game are spent building shaders and uploading textures, not drawing. */
const WARMING_UP_SECONDS = 3;
/** How long the pace must hold before more pixels are tried, and how far a failed try pushes that out. */
const RAISE_AFTER_SECONDS = { first: 2, longest: 120, growth: 2 };
/** A raise that has to be taken back within this long was a mistake, not a change of scenery. */
const RAISE_ON_TRIAL_SECONDS = 10;

/**
 * Down is quick and proportional; up is slow and one step at a time, and a
 * step that could not be held is taken back and not tried again for a while,
 * so the picture does not keep changing sharpness.
 */
export default class ResolutionGovernor {
  private currentScale = SCALE.highest;
  private judgedFrames: number[] = [];
  private judgedSeconds = 0;
  private settlingSeconds = WARMING_UP_SECONDS;
  private unhurriedSeconds = 0;
  private raiseAfterSeconds = RAISE_AFTER_SECONDS.first;
  private scaleBeforeRaise?: number;
  private secondsSinceRaise = 0;

  public get scale(): number {
    return this.currentScale;
  }

  /** True when the scale changed and the drawing buffer has to follow. */
  public noteFrame(frameSeconds: number): boolean {
    if (frameSeconds >= STALLED_FRAME_SECONDS) {
      return false;
    }
    if (this.settlingSeconds > 0) {
      this.settlingSeconds -= frameSeconds;
      return false;
    }
    this.judgedFrames.push(frameSeconds);
    this.judgedSeconds += frameSeconds;
    if (this.judgedSeconds < JUDGED_OVER.seconds || this.judgedFrames.length < JUDGED_OVER.frames) {
      return false;
    }
    const judgedSeconds = this.judgedSeconds;
    // the mean, not the median: a display paces frames in whole refreshes, so a scene
    // that is a little too slow shows as a mix of quick frames and doubled ones
    const typicalFrameSeconds = judgedSeconds / this.judgedFrames.length;
    this.judgedFrames = [];
    this.judgedSeconds = 0;
    return this.settleOn(this.scaleFor(typicalFrameSeconds, judgedSeconds));
  }

  private scaleFor(typicalFrameSeconds: number, judgedSeconds: number): number {
    if (typicalFrameSeconds > SLOWEST_ACCEPTABLE_FRAME_SECONDS) {
      this.unhurriedSeconds = 0;
      return this.lowered(typicalFrameSeconds);
    }
    this.secondsSinceRaise += judgedSeconds;
    if (this.secondsSinceRaise > RAISE_ON_TRIAL_SECONDS) {
      this.scaleBeforeRaise = undefined;
    }
    if (typicalFrameSeconds > UNHURRIED_FRAME_SECONDS) {
      this.unhurriedSeconds = 0;
      return this.currentScale;
    }
    this.unhurriedSeconds += judgedSeconds;
    if (this.unhurriedSeconds < this.raiseAfterSeconds || this.currentScale >= SCALE.highest) {
      return this.currentScale;
    }
    this.unhurriedSeconds = 0;
    this.secondsSinceRaise = 0;
    this.scaleBeforeRaise = this.currentScale;
    return this.currentScale + SCALE.raiseBy;
  }

  private lowered(typicalFrameSeconds: number): number {
    if (this.scaleBeforeRaise !== undefined) {
      const held = this.scaleBeforeRaise;
      this.scaleBeforeRaise = undefined;
      this.raiseAfterSeconds = Math.min(
        RAISE_AFTER_SECONDS.longest,
        this.raiseAfterSeconds * RAISE_AFTER_SECONDS.growth
      );
      return held;
    }
    // frame time follows the pixel count, and the pixel count the square of the scale;
    // but a frame that missed a refresh by a hair reads as twice too slow, so the
    // drop is taken in steps and judged again
    return Math.max(
      this.currentScale - SCALE.largestDrop,
      this.currentScale * Math.sqrt(AIMED_FRAME_SECONDS / typicalFrameSeconds)
    );
  }

  private settleOn(wantedScale: number): boolean {
    const scale = clamp(Math.round(wantedScale / SCALE.step) * SCALE.step, SCALE.lowest, SCALE.highest);
    if (scale === this.currentScale) {
      return false;
    }
    this.currentScale = scale;
    this.settlingSeconds = SETTLING_SECONDS;
    return true;
  }
}

function clamp(value: number, lowest: number, highest: number): number {
  return Math.min(highest, Math.max(lowest, value));
}
