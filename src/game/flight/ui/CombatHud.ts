const STICK_BOX_PX = 64;
const STICK_DOT_PX = 10;
/** How far from the middle of the screen the off-screen pointer rides, as a share of each half. */
const CUE_ORBIT_SHARE = 0.78;

export interface MissionReadout {
  waveNumber: number;
  waveCount: number;
  objective: string;
  targetsLeft: number;
  targetsInWave: number;
  score: number;
  elapsedSeconds: number;
}

export interface SystemsReadout {
  gearDown: boolean;
  gearInTransit: boolean;
  flapsDown: boolean;
  brakesOn: boolean;
  roundsLeft: number;
  lockedOn: boolean;
}

export interface TargetCue {
  label: string;
  /** -1..1 across the screen and up it, from the middle; any length - only the direction is used. */
  towardX: number;
  towardY: number;
  distanceMeters: number;
}

const KEY_HINTS: ReadonlyArray<readonly [string, string]> = [
  ["W / S", "THROTTLE"],
  ["ARROWS", "STICK"],
  ["HOLD MOUSE", "STICK"],
  ["SHIFT + PULL", "LIMITER OFF  ·  NOSE PAST THE STALL"],
  ["A / D", "RUDDER"],
  ["SPACE", "CANNON  ·  RING ON TARGET = LOCK"],
  ["G", "GEAR"],
  ["B", "BRAKES"],
  ["R", "RESPAWN"],
];

type LampName = "gear" | "flaps" | "brakes" | "gun" | "lock";

const LAMP_LABELS: Record<LampName, string> = {
  gear: "GEAR",
  flaps: "FLAPS",
  brakes: "BRAKE",
  gun: "GUN",
  lock: "LOCK",
};

export default class CombatHud {
  private readonly mission = element("div", "mission-panel");
  private readonly missionWave = element("div", "mission-wave");
  private readonly missionObjective = element("div", "mission-objective");
  private readonly missionTally = element("div", "mission-tally");
  private readonly systems = element("div", "systems-panel");
  private readonly lamps: Record<LampName, HTMLElement>;
  private readonly stickDot = element("div", "stick-dot");
  private readonly stickBox = element("div", "stick-box");
  private readonly hints = element("div", "key-hints");
  private readonly cue = element("div", "target-cue");
  private readonly cueArrow = element("div", "target-cue-arrow");
  private readonly cueRange = element("div", "target-cue-range");

  /** What each element last showed, so an unchanged frame writes nothing to the page. */
  private readonly shown = new Map<HTMLElement, string>();

  constructor() {
    this.mission.append(this.missionWave, this.missionObjective, this.missionTally);

    this.lamps = {
      gear: element("div", "lamp"),
      flaps: element("div", "lamp"),
      brakes: element("div", "lamp"),
      gun: element("div", "lamp"),
      lock: element("div", "lamp"),
    };
    const lampColumn = element("div", "lamp-column");
    lampColumn.append(...Object.values(this.lamps));
    this.stickBox.append(this.stickDot);
    this.stickBox.style.width = `${STICK_BOX_PX}px`;
    this.stickBox.style.height = `${STICK_BOX_PX}px`;
    this.systems.append(lampColumn, this.stickBox);

    KEY_HINTS.forEach(([key, action]) => {
      const row = element("div", "key-hint");
      const keyCap = element("span", "key-cap");
      keyCap.textContent = key;
      row.append(keyCap, action);
      this.hints.append(row);
    });

    this.cue.append(this.cueArrow, this.cueRange);
    this.cue.style.display = "none";

    document.body.append(this.mission, this.systems, this.hints, this.cue);
  }

  public setMission(readout: MissionReadout): void {
    this.write(this.missionWave, `WAVE ${readout.waveNumber}/${readout.waveCount}`);
    this.write(this.missionObjective, readout.objective);
    this.write(
      this.missionTally,
      `TARGETS ${readout.targetsLeft}/${readout.targetsInWave}   SCORE ${String(readout.score).padStart(4, "0")}   ${clock(readout.elapsedSeconds)}`
    );
  }

  public setSystems(readout: SystemsReadout): void {
    this.light("gear", readout.gearInTransit ? "moving" : readout.gearDown ? "on" : "off");
    this.light("flaps", readout.flapsDown ? "on" : "off");
    this.light("brakes", readout.brakesOn ? "on" : "off");
    this.light("gun", readout.roundsLeft > 0 ? "on" : "empty", ` ${readout.roundsLeft}`);
    this.light("lock", readout.lockedOn ? "locked" : "off");
  }

  /** `roll` and `pitch` are -1..1; pulling back moves the dot down, as the stick itself moves. */
  public setStick(roll: number, pitch: number, gripped: boolean): void {
    const reach = (STICK_BOX_PX - STICK_DOT_PX) / 2;
    const transform = `translate(${Math.round(roll * reach)}px, ${Math.round(pitch * reach)}px)`;
    if (this.shown.get(this.stickDot) !== transform) {
      this.shown.set(this.stickDot, transform);
      this.stickDot.style.transform = transform;
    }
    this.classify(this.stickBox, gripped ? "stick-box gripped" : "stick-box");
  }

  public setHintsVisible(visible: boolean): void {
    this.classify(this.hints, visible ? "key-hints" : "key-hints hidden");
  }

  public setTargetCue(cue: TargetCue | undefined): void {
    if (!cue) {
      this.display(this.cue, "none");
      return;
    }
    this.display(this.cue, "block");
    const angle = Math.atan2(-cue.towardY, cue.towardX);
    const x = 50 + Math.cos(angle) * CUE_ORBIT_SHARE * 50;
    const y = 50 + Math.sin(angle) * CUE_ORBIT_SHARE * 50;
    this.cue.style.left = `${x.toFixed(1)}%`;
    this.cue.style.top = `${y.toFixed(1)}%`;
    this.cueArrow.style.transform = `rotate(${angle.toFixed(3)}rad)`;
    this.write(this.cueRange, `${cue.label} ${(cue.distanceMeters / 1000).toFixed(1)} KM`);
  }

  public dispose(): void {
    [this.mission, this.systems, this.hints, this.cue].forEach((panel) => panel.remove());
  }

  private light(name: LampName, state: string, suffix = ""): void {
    const lamp = this.lamps[name];
    this.write(lamp, LAMP_LABELS[name] + suffix);
    this.classify(lamp, `lamp ${state}`);
  }

  private write(target: HTMLElement, text: string): void {
    if (this.shown.get(target) !== text) {
      this.shown.set(target, text);
      target.textContent = text;
    }
  }

  private classify(target: HTMLElement, className: string): void {
    if (target.className !== className) {
      target.className = className;
    }
  }

  private display(target: HTMLElement, value: string): void {
    if (target.style.display !== value) {
      target.style.display = value;
    }
  }
}

function element(tag: string, className: string): HTMLElement {
  const created = document.createElement(tag);
  created.className = className;
  return created;
}

function clock(seconds: number): string {
  const whole = Math.floor(seconds);
  const minutes = Math.floor(whole / 60);
  return `${String(minutes).padStart(2, "0")}:${String(whole % 60).padStart(2, "0")}`;
}
