import * as THREE from "three";

export interface VerticalTapeOptions {
  container: HTMLElement;
  title: string;
  min: number;
  max: number;
  tickStep: number;
  majorStep: number;
  pixelsPerUnit: number;
  side: "left" | "right";
  windowHeightPx?: number;
}

const DEFAULT_WINDOW_HEIGHT_PX = 280;

/** Scrolling vertical instrument tape (altitude, speed) with a fixed center readout. */
export default class VerticalTape {
  private readonly root: HTMLElement;
  private readonly tape: HTMLElement;
  private readonly readout: HTMLElement;
  private lastValue = Number.NaN;

  private readonly windowHeightPx: number;

  constructor(private readonly options: VerticalTapeOptions) {
    this.windowHeightPx = options.windowHeightPx ?? DEFAULT_WINDOW_HEIGHT_PX;
    this.root = document.createElement("div");
    this.root.className = `vtape vtape-${options.side}`;
    this.root.style.height = `${this.windowHeightPx}px`;

    const title = document.createElement("div");
    title.className = "vtape-title";
    title.textContent = options.title;

    this.tape = document.createElement("div");
    this.tape.className = "vtape-tape";
    this.buildTicks();

    const marker = document.createElement("div");
    marker.className = "vtape-marker";

    this.readout = document.createElement("div");
    this.readout.className = "vtape-readout";

    this.root.appendChild(this.tape);
    this.root.appendChild(marker);
    this.root.appendChild(this.readout);
    this.root.appendChild(title);
    options.container.appendChild(this.root);
  }

  public setValue(value: number): void {
    const rounded = Math.round(value);
    if (rounded === this.lastValue) {
      return;
    }
    this.lastValue = rounded;
    const { min, max, pixelsPerUnit } = this.options;
    const clamped = THREE.MathUtils.clamp(value, min, max);
    const offset = this.windowHeightPx / 2 - (max - clamped) * pixelsPerUnit;
    this.tape.style.transform = `translateY(${offset}px)`;
    this.readout.textContent = String(rounded);
  }

  public dispose(): void {
    this.root.remove();
  }

  private buildTicks(): void {
    const { min, max, tickStep, majorStep, pixelsPerUnit } = this.options;
    for (let value = min; value <= max; value += tickStep) {
      const y = (max - value) * pixelsPerUnit;
      const isMajor = value % majorStep === 0;

      const tick = document.createElement("div");
      tick.className = isMajor ? "vtape-tick major" : "vtape-tick";
      tick.style.top = `${y}px`;
      this.tape.appendChild(tick);

      if (isMajor) {
        const label = document.createElement("div");
        label.className = "vtape-label";
        label.style.top = `${y}px`;
        label.textContent = String(value);
        this.tape.appendChild(label);
      }
    }
  }
}
