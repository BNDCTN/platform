import System from "./System";

const MASTER_VOLUME = 0.25;
/** A blocked resume can stay pending forever, so retry on a clock, not on its result. */
const RESUME_RETRY_SECONDS = 0.5;

/**
 * Owns the Web Audio graph's root. Browsers start a context suspended and only
 * let it run once the page has seen a gesture, so this keeps asking until it
 * does - no listener needed, since a frame always follows the gesture.
 */
export default class AudioSystem extends System {
  private nodes?: { context: AudioContext; destination: GainNode };
  private secondsSinceResumeAttempt = RESUME_RETRY_SECONDS;

  public initialize(): void {
    const context = new AudioContext();
    const destination = context.createGain();
    destination.gain.value = MASTER_VOLUME;
    destination.connect(context.destination);
    this.nodes = { context, destination };
  }

  public update(deltaSeconds: number): void {
    const context = this.nodes?.context;
    if (!context || context.state !== "suspended") {
      return;
    }
    this.secondsSinceResumeAttempt += deltaSeconds;
    if (this.secondsSinceResumeAttempt < RESUME_RETRY_SECONDS) {
      return;
    }
    this.secondsSinceResumeAttempt = 0;
    void context.resume().catch(() => undefined);
  }

  /** Undefined until initialize has run; sound sources are optional by design. */
  public get graph(): { context: AudioContext; destination: AudioNode } | undefined {
    return this.nodes;
  }

  public dispose(): void {
    this.nodes?.destination.disconnect();
    void this.nodes?.context.close().catch(() => undefined);
    this.nodes = undefined;
  }
}
