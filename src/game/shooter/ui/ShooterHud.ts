const CROSSHAIR_TICKS = ["is-top", "is-right", "is-bottom", "is-left"];

/** How far each shot throws the ticks out from the centre, and where that stops. */
const BLOOM_PER_SHOT_PIXELS = 6;
const MAX_BLOOM_PIXELS = 14;
/** Time constant of the ticks closing back in: settled between two bursts, not between two shots. */
const BLOOM_RECOVERY_SECONDS = 0.12;
const HIT_MARKER_SECONDS = 0.22;

/** Crosshair, readout and banner. The readout and banner reuse the shared HUD styles. */
export default class ShooterHud {
  private readonly crosshair: HTMLElement;
  private readonly hitMarker: HTMLElement;
  private readonly readout: HTMLElement;
  private readonly banner: HTMLElement;
  private readonly hint: HTMLElement;
  private lastText?: string;
  private lastHint?: string;

  private bloomPixels = 0;
  private hitMarkerSecondsLeft = 0;

  constructor() {
    this.hitMarker = element("crosshair-hit");
    this.crosshair = element("crosshair");
    this.crosshair.append(
      element("crosshair-dot"),
      ...CROSSHAIR_TICKS.map((side) => element(`crosshair-tick ${side}`)),
      this.hitMarker
    );

    this.readout = element("hud-info shooter-readout");
    this.banner = element("hud-warning");
    this.hint = element("hud-info shooter-hint");

    document.body.append(this.crosshair, this.readout, this.banner, this.hint);
  }

  public update(deltaSeconds: number): void {
    this.bloomPixels *= Math.exp(-deltaSeconds / BLOOM_RECOVERY_SECONDS);
    this.hitMarkerSecondsLeft = Math.max(0, this.hitMarkerSecondsLeft - deltaSeconds);

    this.crosshair.style.setProperty("--bloom", `${this.bloomPixels.toFixed(1)}px`);
    this.hitMarker.style.opacity = (this.hitMarkerSecondsLeft / HIT_MARKER_SECONDS).toFixed(2);
  }

  public showShot(): void {
    this.bloomPixels = Math.min(MAX_BLOOM_PIXELS, this.bloomPixels + BLOOM_PER_SHOT_PIXELS);
  }

  /** A cross over the crosshair for a hit, a red one for the hit that finished the target. */
  public showHit(destroyed: boolean): void {
    this.hitMarkerSecondsLeft = HIT_MARKER_SECONDS;
    this.hitMarker.classList.toggle("is-kill", destroyed);
  }

  public setReadout(text: string): void {
    if (text === this.lastText) {
      return;
    }
    this.lastText = text;
    this.readout.textContent = text;
  }

  public setBanner(text: string): void {
    this.banner.textContent = text;
  }

  /** Stays up for as long as it is true, unlike the banner. Empty hides it. */
  public setHint(text: string): void {
    if (text === this.lastHint) {
      return;
    }
    this.lastHint = text;
    this.hint.textContent = text;
    this.hint.hidden = text === "";
  }

  public dispose(): void {
    this.crosshair.remove();
    this.readout.remove();
    this.banner.remove();
    this.hint.remove();
  }
}

function element(className: string): HTMLElement {
  const created = document.createElement("div");
  created.className = className;
  return created;
}
