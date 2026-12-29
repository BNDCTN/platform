import * as THREE from "three";
import VerticalTape from "@/ui/VerticalTape";

const COMPASS_PX_PER_DEGREE = 4;
const COMPASS_WIDTH_PX = 360;
// the tape spans -180°..540° so any heading has a full window on both sides
const COMPASS_TAPE_START_DEGREES = -180;
const COMPASS_TAPE_END_DEGREES = 540;

const CARDINAL_LABELS: Record<number, string> = { 0: "N", 90: "E", 180: "S", 270: "W" };

const ADI_BALL_SIZE_PX = 400;
const ADI_PITCH_PX_PER_DEGREE = 2;
const ADI_PITCH_MARK_DEGREES = [-30, -20, -10, 10, 20, 30];

export default class FlightHud {
  private readonly sight: HTMLElement;
  private readonly warning: HTMLElement;
  private readonly compass: HTMLElement;
  private readonly compassTape: HTMLElement;
  private readonly cluster: HTMLElement;
  private readonly adiBall: HTMLElement;
  private readonly info: HTMLElement;
  private readonly speedTape: VerticalTape;
  private readonly altitudeTape: VerticalTape;
  // undefined = "nothing rendered yet"; every value in range is a legitimate reading
  private lastInfo?: string;
  private lastHeading?: number;
  private lastPitch?: number;
  private lastRoll?: number;

  constructor() {
    this.sight = document.createElement("div");
    this.sight.className = "sight";
    this.sight.innerHTML = "<span></span>";

    this.warning = document.createElement("div");
    this.warning.className = "hud-warning";

    this.compass = document.createElement("div");
    this.compass.className = "compass";
    this.compassTape = document.createElement("div");
    this.compassTape.className = "compass-tape";
    this.buildCompassTape();
    const compassMarker = document.createElement("div");
    compassMarker.className = "compass-marker";
    this.compass.appendChild(this.compassTape);
    this.compass.appendChild(compassMarker);

    // GTA-style corner cluster: [SPD tape] [attitude indicator + THR] [ALT tape]
    this.cluster = document.createElement("div");
    this.cluster.className = "attitude-cluster";

    this.speedTape = new VerticalTape({
      container: this.cluster,
      title: "SPD",
      min: 0,
      max: 1800,
      tickStep: 20,
      majorStep: 100,
      pixelsPerUnit: 0.5,
      side: "left",
      windowHeightPx: 180,
    });

    const column = document.createElement("div");
    column.className = "adi-column";
    const adi = document.createElement("div");
    adi.className = "adi";
    this.adiBall = this.buildAdiBall();
    adi.appendChild(this.adiBall);
    adi.appendChild(this.buildWaterline());
    this.info = document.createElement("div");
    this.info.className = "hud-info";
    column.appendChild(adi);
    column.appendChild(this.info);
    this.cluster.appendChild(column);

    this.altitudeTape = new VerticalTape({
      container: this.cluster,
      title: "ALT",
      min: 0,
      max: 4500,
      tickStep: 50,
      majorStep: 250,
      pixelsPerUnit: 0.2,
      side: "right",
      windowHeightPx: 180,
    });

    document.body.appendChild(this.compass);
    document.body.appendChild(this.cluster);
    document.body.appendChild(this.sight);
    document.body.appendChild(this.warning);
  }

  public setCrosshairVisible(visible: boolean): void {
    this.sight.style.display = visible ? "block" : "none";
  }

  public setInfo(text: string): void {
    if (text === this.lastInfo) {
      return;
    }
    this.lastInfo = text;
    this.info.textContent = text;
  }

  public setWarning(text: string): void {
    this.warning.textContent = text;
  }

  /** heading in degrees: 0 = N, 90 = E. */
  public setHeading(headingDegrees: number): void {
    const rounded = Math.round(headingDegrees * 10) / 10;
    if (rounded === this.lastHeading) {
      return;
    }
    this.lastHeading = rounded;
    const offset =
      COMPASS_WIDTH_PX / 2 -
      (rounded - COMPASS_TAPE_START_DEGREES) * COMPASS_PX_PER_DEGREE;
    this.compassTape.style.transform = `translateX(${offset}px)`;
  }

  /** Rolls and shifts the artificial horizon to mirror the plane's attitude. */
  public setAttitude(pitchDegrees: number, rollDegrees: number): void {
    const pitch = Math.round(pitchDegrees * 2) / 2;
    const roll = Math.round(rollDegrees * 2) / 2;
    if (pitch === this.lastPitch && roll === this.lastRoll) {
      return;
    }
    this.lastPitch = pitch;
    this.lastRoll = roll;
    this.adiBall.style.transform = `rotate(${roll}deg) translateY(${pitch * ADI_PITCH_PX_PER_DEGREE}px)`;
  }

  /** metres. */
  public setAltitude(altitude: number): void {
    this.altitudeTape.setValue(altitude);
  }

  /** km/h. */
  public setSpeed(speed: number): void {
    this.speedTape.setValue(speed);
  }

  public dispose(): void {
    this.sight.remove();
    this.warning.remove();
    this.compass.remove();
    this.cluster.remove();
  }

  private buildCompassTape(): void {
    for (
      let degrees = COMPASS_TAPE_START_DEGREES;
      degrees <= COMPASS_TAPE_END_DEGREES;
      degrees += 15
    ) {
      const x = (degrees - COMPASS_TAPE_START_DEGREES) * COMPASS_PX_PER_DEGREE;
      const normalized = THREE.MathUtils.euclideanModulo(degrees, 360);

      const tick = document.createElement("div");
      tick.className = normalized % 45 === 0 ? "compass-tick major" : "compass-tick";
      tick.style.left = `${x}px`;
      this.compassTape.appendChild(tick);

      const cardinal = CARDINAL_LABELS[normalized];
      if (cardinal) {
        const label = document.createElement("div");
        label.className = "compass-label";
        label.style.left = `${x}px`;
        label.textContent = cardinal;
        this.compassTape.appendChild(label);
      }
    }
  }

  private buildAdiBall(): HTMLElement {
    const ball = document.createElement("div");
    ball.className = "adi-ball";

    const sky = document.createElement("div");
    sky.className = "adi-sky";
    const ground = document.createElement("div");
    ground.className = "adi-ground";
    const horizon = document.createElement("div");
    horizon.className = "adi-horizon";

    ball.appendChild(sky);
    ball.appendChild(ground);
    ball.appendChild(horizon);

    for (const degrees of ADI_PITCH_MARK_DEGREES) {
      const mark = document.createElement("div");
      mark.className = degrees % 20 === 0 ? "adi-pitch major" : "adi-pitch";
      mark.style.top = `${ADI_BALL_SIZE_PX / 2 - degrees * ADI_PITCH_PX_PER_DEGREE}px`;
      ball.appendChild(mark);
    }
    return ball;
  }

  /** Fixed aircraft symbol: one continuous line with an integrated center vee. */
  private buildWaterline(): HTMLElement {
    const overlay = document.createElement("div");
    overlay.className = "adi-fixed";
    overlay.innerHTML =
      '<svg class="adi-waterline" viewBox="0 0 160 24" xmlns="http://www.w3.org/2000/svg">' +
      '<path d="M4 8 H64 L80 20 L96 8 H156" fill="none" stroke="#78A200" stroke-width="3" stroke-linejoin="round" stroke-linecap="round"/>' +
      "</svg>";
    return overlay;
  }
}
