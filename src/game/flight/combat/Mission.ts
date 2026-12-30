import * as THREE from "three";
import type World from "@/core/World";
import type F16 from "@/game/flight/F16";
import type Cannon from "./Cannon";
import type { RoundImpact } from "./Cannon";
import type Explosions from "./Explosions";
import Target, { Route } from "./Target";
import type TargetMarkers from "./TargetMarkers";
import { TARGET_KINDS, TargetKind } from "./targetKinds";
import { seaUnder } from "@/game/flight/planet";

interface Sortie {
  kind: TargetKind;
  route: Route;
}

interface Wave {
  name: string;
  sorties: readonly Sortie[];
}

const BALLOON_SWAY_METERS = 3;
const DRONE_SPEED_MPS = 70;
const DRONE_BANK_DEGREES = 25;
const GUNBOAT_SPEED_MPS = 16;

/**
 * Positions are on the chart, meters from the carrier's center along the sea:
 * +x is off the bow, +z to starboard. Everything that flies stays above 350 m: lower, and turning onto
 * a target means banking steeply a few seconds from the sea.
 */
const balloon = (x: number, altitude: number, z: number): Sortie => ({
  kind: TARGET_KINDS.balloon,
  route: { kind: "moored", at: [x, altitude, z], swayMeters: BALLOON_SWAY_METERS },
});

const drone = (
  radiusMeters: number,
  altitude: number,
  startDegrees: number,
  clockwise: boolean
): Sortie => ({
  kind: TARGET_KINDS.drone,
  route: {
    kind: "circuit",
    center: [0, altitude, 0],
    radiusMeters,
    speedMps: DRONE_SPEED_MPS,
    startDegrees,
    clockwise,
    bankDegrees: DRONE_BANK_DEGREES,
  },
});

const gunboat = (
  centerX: number,
  centerZ: number,
  radiusMeters: number,
  startDegrees: number,
  clockwise: boolean
): Sortie => ({
  kind: TARGET_KINDS.gunboat,
  route: {
    kind: "circuit",
    center: [centerX, 0, centerZ],
    radiusMeters,
    speedMps: GUNBOAT_SPEED_MPS,
    startDegrees,
    clockwise,
  },
});

const WAVES: readonly Wave[] = [
  {
    name: "TARGET BALLOONS",
    sorties: [
      balloon(1100, 380, -110),
      balloon(1500, 430, 170),
      balloon(1900, 490, -280),
      balloon(2300, 540, 90),
      balloon(1750, 360, 430),
      balloon(2650, 460, -90),
    ],
  },
  {
    name: "RAIDER DRONES",
    sorties: [
      drone(1100, 420, 0, true),
      drone(1300, 500, 75, false),
      drone(1500, 580, 150, true),
      drone(1700, 460, 220, false),
      drone(1250, 640, 290, true),
    ],
  },
  {
    name: "GUNBOATS",
    sorties: [
      gunboat(500, -900, 350, 0, true),
      gunboat(-600, 950, 300, 120, false),
      gunboat(1400, 550, 400, 240, true),
      gunboat(-1000, -650, 280, 60, false),
    ],
  },
  {
    name: "FINAL RAID",
    sorties: [
      drone(900, 400, 30, true),
      drone(1200, 520, 160, false),
      drone(1500, 640, 270, true),
      gunboat(900, -500, 320, 90, false),
      gunboat(-300, 1100, 380, 200, true),
      balloon(-1500, 460, -300),
      balloon(-1900, 560, 250),
    ],
  },
];

const PAUSE_BETWEEN_WAVES_SECONDS = 4;
const CRASH_PENALTY = 200;
const LANDING_BONUS = 300;
/** Half the wingspan: a target this close to the airframe's origin has been flown into. */
const AIRFRAME_REACH_METERS = 5;
const FLYING_SPEED_MPS = 40;

export type MissionPhase = "engaging" | "betweenWaves" | "complete";

export default class Mission {
  public score = 0;
  public elapsedSeconds = 0;

  private phase: MissionPhase = "betweenWaves";
  private waveIndex = 0;
  private pauseSecondsLeft = 0;
  private hasFlown = false;
  private wasRammed = false;
  private announcement?: string;
  /** Bumped by `restart`, so a wave still being spawned for the old game is thrown away. */
  private generation = 0;

  private readonly targets: Target[] = [];
  private readonly wrecks: Target[] = [];
  private readonly waterline = new THREE.Vector3();

  constructor(
    private readonly world: World,
    private readonly aircraft: F16,
    private readonly cannon: Cannon,
    private readonly explosions: Explosions,
    private readonly markers: TargetMarkers
  ) {
    this.cannon.targets = this.targets;
    this.cannon.onImpact = this.onImpact;
    this.markers.targets = this.targets;
  }

  public start(): Promise<void> {
    return this.deployWave(0);
  }

  public restart(): Promise<void> {
    this.generation += 1;
    this.targets.forEach((target) => this.world.destroy(target));
    this.targets.length = 0;
    this.wrecks.length = 0;
    this.score = 0;
    this.elapsedSeconds = 0;
    this.hasFlown = false;
    return this.deployWave(0);
  }

  public update(deltaSeconds: number): void {
    this.buryWrecks();
    if (this.phase === "complete") {
      return;
    }
    this.hasFlown ||=
      !this.aircraft.hasWeightOnWheels && this.aircraft.speed > FLYING_SPEED_MPS;
    if (this.hasFlown) {
      this.elapsedSeconds += deltaSeconds;
    }
    if (!this.aircraft.isWrecked) {
      this.checkForRamming();
    }
    if (this.phase === "betweenWaves" && this.pauseSecondsLeft > 0) {
      this.pauseSecondsLeft -= deltaSeconds;
      if (this.pauseSecondsLeft <= 0) {
        void this.deployWave(this.waveIndex + 1);
      }
    }
  }

  public dispose(): void {
    this.generation += 1;
    this.cannon.onImpact = undefined;
    this.targets.forEach((target) => this.world.destroy(target));
    this.targets.length = 0;
  }

  public creditLanding(): void {
    this.cannon.rearm();
    if (this.phase === "complete") {
      this.announcement = "TRAPPED  GUN REARMED";
      return;
    }
    this.score += LANDING_BONUS;
    this.announcement = `TRAPPED  +${LANDING_BONUS}  GUN REARMED`;
  }

  public penalizeCrash(): void {
    if (this.phase === "complete") {
      return;
    }
    this.score = Math.max(0, this.score - CRASH_PENALTY);
  }

  public takeRamming(): boolean {
    const rammed = this.wasRammed;
    this.wasRammed = false;
    return rammed;
  }

  public takeAnnouncement(): string | undefined {
    const text = this.announcement;
    this.announcement = undefined;
    return text;
  }

  public get currentPhase(): MissionPhase {
    return this.phase;
  }

  public get waveNumber(): number {
    return this.waveIndex + 1;
  }

  public get waveCount(): number {
    return WAVES.length;
  }

  public get waveName(): string {
    return WAVES[this.waveIndex].name;
  }

  public get targetsInWave(): number {
    return WAVES[this.waveIndex].sorties.length;
  }

  public get targetsLeft(): number {
    return this.targets.filter((target) => target.health.isAlive).length;
  }

  public get hasTakenOff(): boolean {
    return this.hasFlown;
  }

  public nearestTargetTo(point: THREE.Vector3): Target | undefined {
    let nearest: Target | undefined;
    let nearestDistance = Infinity;
    for (const target of this.targets) {
      const distance = target.hitCenter.distanceToSquared(point);
      if (target.health.isAlive && distance < nearestDistance) {
        nearest = target;
        nearestDistance = distance;
      }
    }
    return nearest;
  }

  private async deployWave(index: number): Promise<void> {
    const generation = this.generation;
    this.waveIndex = index;
    this.phase = "betweenWaves";
    this.pauseSecondsLeft = 0;

    const spawned = await Promise.all(
      WAVES[index].sorties.map(({ kind, route }) => this.world.spawn(new Target(kind, route)))
    );
    if (generation !== this.generation) {
      spawned.forEach((target) => this.world.destroy(target));
      return;
    }
    this.targets.push(...spawned);
    this.cannon.rearm();
    this.phase = "engaging";
    this.announcement = `WAVE ${index + 1}  ${WAVES[index].name}`;
  }

  private onImpact = (impact: RoundImpact): void => {
    if (impact.surface === "water") {
      this.explosions.burst("splash", impact.point);
      return;
    }
    const target = impact.target;
    this.explosions.burst("cannonHit", impact.point, target?.velocity);
    if (target?.health.damage(1)) {
      this.destroyTarget(target);
    }
  };

  private checkForRamming(): void {
    const airframe = this.aircraft.object3d.position;
    for (const target of this.targets) {
      const reach = target.kind.hitRadiusMeters + AIRFRAME_REACH_METERS;
      if (target.health.isAlive && target.hitCenter.distanceToSquared(airframe) < reach * reach) {
        target.health.damage(Infinity);
        this.destroyTarget(target);
        this.wasRammed = true;
      }
    }
  }

  /** The entity itself goes at the next frame: this can run in the middle of the world's own pass over its entities. */
  private destroyTarget(target: Target): void {
    this.explosions.burst(target.kind.burst, target.hitCenter, target.velocity);
    if (target.kind.afloat) {
      this.explosions.burst("splash", seaUnder(target.hitCenter, this.waterline));
    }
    this.score += target.kind.score;
    target.object3d.visible = false;
    this.wrecks.push(target);
  }

  private buryWrecks(): void {
    if (this.wrecks.length === 0) {
      return;
    }
    this.wrecks.forEach((wreck) => {
      this.targets.splice(this.targets.indexOf(wreck), 1);
      this.world.destroy(wreck);
    });
    this.wrecks.length = 0;

    if (this.targets.length > 0 || this.phase !== "engaging") {
      return;
    }
    if (this.waveIndex + 1 < WAVES.length) {
      this.phase = "betweenWaves";
      this.pauseSecondsLeft = PAUSE_BETWEEN_WAVES_SECONDS;
      this.announcement = "WAVE CLEARED";
    } else {
      this.phase = "complete";
      this.announcement = "MISSION COMPLETE";
    }
  }
}
