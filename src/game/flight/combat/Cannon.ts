import * as THREE from "three";
import GameObject from "@/core/GameObject";
import { createRayHit } from "@/core/systems/PhysicsSystem";
import type PhysicsSystem from "@/core/systems/PhysicsSystem";
import type CameraSystem from "@/core/systems/CameraSystem";
import type AudioSystem from "@/core/systems/AudioSystem";
import type F16 from "@/game/flight/F16";
import { OVERLAY_LAYER, OVERLAY_RENDER_ORDER } from "@/game/flight/constants";
import { altitudeOf, skywardAt } from "@/game/flight/planet";
import type { Ground } from "@/game/flight/planet";
import { EARTH_GRAVITY_MPS2 } from "@/game/flight/units";
import CannonSound from "./CannonSound";
import type Target from "./Target";

/** M61A1 Vulcan as fitted to the F-16: published rate, muzzle velocity, load and dispersion. */
const M61 = {
  roundsPerSecond: 100,
  muzzleSpeedMps: 1050,
  magazineRounds: 511,
  /** 8 mils across holds 80 % of a burst. */
  dispersionRadians: 0.004,
};

/** Not the real airplane's figure: a single drum is five seconds of trigger, too little for a mission. */
const DRUMS_CARRIED = 3;
const ROUNDS_CARRIED = M61.magazineRounds * DRUMS_CARRIED;

const ROUND_LIFE_SECONDS = 1.6;
const MOST_LIVE_ROUNDS = Math.ceil(M61.roundsPerSecond * ROUND_LIFE_SECONDS) + 8;
/** The streak a tracer leaves in the eye, not the length of the projectile. */
const TRACER_LENGTH_METERS = 18;
const TRACER_COLOR = 0xffb648;
const CORNERS_PER_TRACER = 4;
/** About three pixels on a screen a thousand pixels tall, at any distance. */
const TRACER_WIDTH_PER_METER_OF_RANGE = 0.003;
const TRACER_NARROWEST_METERS = 0.08;

/** Gun port on the port strake beside the cockpit, in the airframe's own meters. */
const MUZZLE = new THREE.Vector3(3.2, 1.15, -0.75);
/**
 * Holds the gun on a target put inside the sight's ring. Without it the gun
 * cannot be aimed with a keyboard: a balloon at 700 m is half a degree wide.
 */
const FIRE_CONTROL = {
  /** Under a second of flight for the rounds, so a burst is seen to land before the next one. */
  rangeMeters: 1100,
  /** Half-angle of the ring a target has to be put inside. */
  acquireDegrees: 5,
  /** Once held, a target is kept this many times farther out. */
  holdWiderBy: 1.6,
  /** Passes of the flight-time estimate; each one is good for another digit. */
  leadPasses: 3,
};
/** With nothing to shoot at, the sight shows where the rounds are at this range. */
const SIGHT_RANGE_METERS = 700;
/** A target this far off the shot line still sets the range the sight is drawn at. */
const RANGING_DEGREES = 20;
const SIGHT_TEXTURE_PIXELS = 256;
/** The ring's radius in the sight's picture, as a share of its width. */
const RING_SHARE_OF_PICTURE = 0.42;
/** With the fire control off the ring is only a mark, this many degrees across its radius. */
const UNASSISTED_RING_DEGREES = 1.3;
const LOCKED_SIGHT_SHARE_OF_VIEW_HEIGHT = 0.06;
const SIGHT_COLOR = "#a6e22e";
const LOCKED_COLOR = "#ff3b30";

/** Nothing solid stands taller than this, so rounds above it skip the ray cast. */
const TALLEST_SOLID_METERS = 150;
const SEA_SURFACE_TOLERANCE_METERS = 0.5;
const FLASH_METERS: readonly [number, number] = [0.5, 1.1];

export type StruckSurface = "target" | "solid" | "water";

export interface RoundImpact {
  /** Reused between impacts: copy it to keep it. */
  point: THREE.Vector3;
  surface: StruckSurface;
  target?: Target;
}

export default class Cannon extends GameObject {
  public isTriggerHeld = false;
  public isSightShown = true;
  /** Half-angle of the sight's ring; 0 switches the fire control off and the gun fires down the bore. */
  public lockConeDegrees = FIRE_CONTROL.acquireDegrees;
  public targets: readonly Target[] = [];
  public terrain?: Ground;
  public onImpact?: (impact: RoundImpact) => void;

  private roundsLeft = ROUNDS_CARRIED;
  private roundsOwed = 0;
  private firedSinceLastFrame = false;

  private readonly positions = new Float32Array(MOST_LIVE_ROUNDS * 3);
  private readonly velocities = new Float32Array(MOST_LIVE_ROUNDS * 3);
  /** Seconds each round has flown; negative marks a free slot. */
  private readonly ages = new Float32Array(MOST_LIVE_ROUNDS).fill(-1);
  private nextSlot = 0;

  private tracerVertices?: THREE.BufferAttribute;
  private flash?: THREE.Mesh;
  private sight?: THREE.Sprite;
  private freeSight?: THREE.SpriteMaterial;
  private lockedSight?: THREE.SpriteMaterial;
  private heldTarget?: Target;
  private sightRangeMeters = SIGHT_RANGE_METERS;
  private sound?: CannonSound;

  private readonly muzzle = new THREE.Vector3();
  private readonly bore = new THREE.Vector3();
  /** Where a round fired down the bore actually heads: the airplane's own speed rides along. */
  private readonly shotLine = new THREE.Vector3();
  private readonly firingSolution = new THREE.Vector3();
  private readonly lineOfSight = new THREE.Vector3();
  private readonly closing = new THREE.Vector3();
  private readonly aircraftVelocity = new THREE.Vector3();
  private readonly skywardAtTheGun = new THREE.Vector3(0, 1, 0);
  private readonly skywardAtTheRound = new THREE.Vector3();
  private readonly scatter = new THREE.Vector3();
  private readonly from = new THREE.Vector3();
  private readonly to = new THREE.Vector3();
  private readonly travel = new THREE.Vector3();
  private readonly relativeTravel = new THREE.Vector3();
  private readonly toTarget = new THREE.Vector3();
  private readonly rayHit = createRayHit();
  private readonly impact: RoundImpact = { point: new THREE.Vector3(), surface: "water" };

  constructor(
    private readonly physics: PhysicsSystem,
    private readonly cameras: CameraSystem,
    private readonly audio: AudioSystem,
    private readonly aircraft: F16
  ) {
    super();
  }

  public init(): void {
    this.object3d.add(this.buildTracers(), this.buildFlash(), this.buildSight());
    const graph = this.audio.graph;
    if (graph) {
      this.sound = new CannonSound(graph.context, graph.destination);
    }
  }

  public dispose(): void {
    this.sound?.dispose();
    super.dispose();
  }

  public get rounds(): number {
    return this.roundsLeft;
  }

  public get lockedTarget(): Target | undefined {
    return this.heldTarget;
  }

  public get isFiring(): boolean {
    return this.isTriggerHeld && this.roundsLeft > 0 && !this.aircraft.isWrecked;
  }

  public rearm(): void {
    this.roundsLeft = ROUNDS_CARRIED;
  }

  public fixedUpdate(deltaSeconds: number): void {
    this.aimAlongBore();
    this.holdATarget();
    if (this.isFiring) {
      this.feed(deltaSeconds);
    } else {
      this.roundsOwed = 0;
    }
    for (let slot = 0; slot < MOST_LIVE_ROUNDS; slot += 1) {
      if (this.ages[slot] >= 0) {
        this.flyRound(slot, deltaSeconds);
      }
    }
  }

  public update(): void {
    this.aimAlongBore();
    this.holdATarget();
    this.drawTracers();
    this.drawFlash();
    this.drawSight();
    this.sound?.setFiring(this.isFiring);
  }

  private feed(deltaSeconds: number): void {
    this.roundsOwed += M61.roundsPerSecond * deltaSeconds;

    while (this.roundsOwed >= 1 && this.roundsLeft > 0) {
      this.roundsOwed -= 1;
      this.roundsLeft -= 1;
      // rounds leave evenly through the step, not in a clump at its start
      const alreadyFlownSeconds = (this.roundsOwed / M61.roundsPerSecond) % deltaSeconds;
      this.launchRound(alreadyFlownSeconds);
    }
    this.firedSinceLastFrame = true;
  }

  private launchRound(alreadyFlownSeconds: number): void {
    const slot = this.nextSlot;
    this.nextSlot = (this.nextSlot + 1) % MOST_LIVE_ROUNDS;

    this.scatter.randomDirection().multiplyScalar(M61.dispersionRadians * Math.random());
    this.travel
      .copy(this.heldTarget ? this.firingSolution : this.bore)
      .add(this.scatter)
      .normalize()
      .multiplyScalar(M61.muzzleSpeedMps)
      .add(this.aircraftVelocity);

    this.from.copy(this.muzzle).addScaledVector(this.travel, alreadyFlownSeconds);
    this.from.toArray(this.positions, slot * 3);
    this.travel.toArray(this.velocities, slot * 3);
    this.ages[slot] = alreadyFlownSeconds;
  }

  private flyRound(slot: number, deltaSeconds: number): void {
    const offset = slot * 3;
    this.from.fromArray(this.positions, offset);
    this.travel
      .fromArray(this.velocities, offset)
      .addScaledVector(
        skywardAt(this.from, this.skywardAtTheRound),
        -EARTH_GRAVITY_MPS2 * deltaSeconds
      );
    this.travel.toArray(this.velocities, offset);
    this.travel.multiplyScalar(deltaSeconds);
    this.to.copy(this.from).add(this.travel);

    this.ages[slot] += deltaSeconds;
    if (this.strikesSomething(deltaSeconds) || this.ages[slot] > ROUND_LIFE_SECONDS) {
      this.ages[slot] = -1;
      return;
    }
    this.to.toArray(this.positions, offset);
  }

  /** Tests this step's flight, `from` to `to`, and reports the impact if there is one. */
  private strikesSomething(deltaSeconds: number): boolean {
    const target = this.targetInTheWay(deltaSeconds);
    if (target) {
      return this.report("target", target);
    }
    if (
      Math.min(altitudeOf(this.from), altitudeOf(this.to)) < TALLEST_SOLID_METERS &&
      this.physics.raycast(this.from, this.to, this.rayHit)
    ) {
      this.impact.point.copy(this.rayHit.point);
      // the sea is a physics body too; where the round met it there is spray, not sparks
      return this.report(
        altitudeOf(this.rayHit.point) < SEA_SURFACE_TOLERANCE_METERS ? "water" : "solid"
      );
    }
    if (this.terrain && this.terrain.clearanceAt(this.to) < 0) {
      this.impact.point.copy(this.to);
      return this.report("solid");
    }
    return false;
  }

  /** Closest approach in the target's own frame: both move during the step. */
  private targetInTheWay(deltaSeconds: number): Target | undefined {
    for (const target of this.targets) {
      if (!target.health.isAlive) {
        continue;
      }
      const relative = this.relativeTravel
        .copy(this.travel)
        .addScaledVector(target.velocity, -deltaSeconds);
      this.toTarget.copy(target.hitCenter).sub(this.from);
      const along = THREE.MathUtils.clamp(
        this.toTarget.dot(relative) / relative.lengthSq(),
        0,
        1
      );
      const miss = this.toTarget.addScaledVector(relative, -along).length();
      if (miss <= target.kind.hitRadiusMeters) {
        this.impact.point.copy(this.from).addScaledVector(this.travel, along);
        return target;
      }
    }
    return undefined;
  }

  private report(surface: StruckSurface, target?: Target): true {
    this.impact.surface = surface;
    this.impact.target = target;
    this.onImpact?.(this.impact);
    return true;
  }

  private aimAlongBore(): void {
    const airframe = this.aircraft.object3d;
    this.muzzle.copy(MUZZLE).applyQuaternion(airframe.quaternion).add(airframe.position);
    this.bore.set(1, 0, 0).applyQuaternion(airframe.quaternion);
    skywardAt(this.muzzle, this.skywardAtTheGun);
    this.aircraft.getVelocity(this.aircraftVelocity);
    this.shotLine
      .copy(this.bore)
      .multiplyScalar(M61.muzzleSpeedMps)
      .add(this.aircraftVelocity)
      .normalize();
  }

  /** A held target is kept inside a wider cone, or the lock would never settle between two targets near the line. */
  private holdATarget(): void {
    const acquire = THREE.MathUtils.degToRad(this.lockConeDegrees);
    const previouslyHeld = this.heldTarget;
    let nearestInTheRing: Target | undefined;
    let nearestTheLine = acquire;
    let nearestForRanging = THREE.MathUtils.degToRad(RANGING_DEGREES);
    let stillHeld = false;
    this.sightRangeMeters = SIGHT_RANGE_METERS;

    for (const target of this.aircraft.isWrecked ? [] : this.targets) {
      if (!target.health.isAlive) {
        continue;
      }
      const range = this.lineOfSight.copy(target.hitCenter).sub(this.muzzle).length();
      if (range > FIRE_CONTROL.rangeMeters) {
        continue;
      }
      const offTheLine = this.lineOfSight.angleTo(this.shotLine);
      if (offTheLine < nearestForRanging) {
        nearestForRanging = offTheLine;
        this.sightRangeMeters = range;
      }
      if (offTheLine < nearestTheLine) {
        nearestTheLine = offTheLine;
        nearestInTheRing = target;
      }
      stillHeld ||= target === previouslyHeld && offTheLine < acquire * FIRE_CONTROL.holdWiderBy;
    }
    this.heldTarget = stillHeld ? previouslyHeld : nearestInTheRing;
    if (this.heldTarget) {
      this.layTheGunOn(this.heldTarget);
    }
  }

  /** The round's flight time and the point it has to reach depend on each other, so the estimate is run a few times over. */
  private layTheGunOn(target: Target): void {
    this.closing.copy(target.velocity).sub(this.aircraftVelocity);
    this.lineOfSight.copy(target.hitCenter).sub(this.muzzle);
    let flightSeconds = this.lineOfSight.length() / M61.muzzleSpeedMps;
    for (let pass = 0; pass < FIRE_CONTROL.leadPasses; pass += 1) {
      this.firingSolution.copy(this.lineOfSight).addScaledVector(this.closing, flightSeconds);
      this.firingSolution.addScaledVector(
        this.skywardAtTheGun,
        (EARTH_GRAVITY_MPS2 * flightSeconds * flightSeconds) / 2
      );
      flightSeconds = this.firingSolution.length() / M61.muzzleSpeedMps;
    }
    this.firingSolution.normalize();
  }

  /** Strips rather than lines: a line is one pixel wide at any distance and all but vanishes against a bright sky. */
  private buildTracers(): THREE.Mesh {
    const geometry = this.trackGeometry(new THREE.BufferGeometry());
    this.tracerVertices = new THREE.BufferAttribute(
      new Float32Array(MOST_LIVE_ROUNDS * CORNERS_PER_TRACER * 3),
      3
    );
    this.tracerVertices.setUsage(THREE.DynamicDrawUsage);
    geometry.setAttribute("position", this.tracerVertices);
    geometry.setIndex(
      Array.from({ length: MOST_LIVE_ROUNDS }, (_unused, slot) => {
        const first = slot * CORNERS_PER_TRACER;
        return [first, first + 1, first + 2, first, first + 2, first + 3];
      }).flat()
    );

    const tracers = new THREE.Mesh(
      geometry,
      this.track(
        new THREE.MeshBasicMaterial({
          color: TRACER_COLOR,
          side: THREE.DoubleSide,
          depthWrite: false,
          toneMapped: false,
          fog: false,
        })
      )
    );
    // the streaks are spread over kilometers, nowhere near this object's origin
    tracers.frustumCulled = false;
    return tracers;
  }

  private drawTracers(): void {
    const vertices = this.tracerVertices;
    if (!vertices) {
      return;
    }
    const eye = this.cameras.camera.position;
    for (let slot = 0; slot < MOST_LIVE_ROUNDS; slot += 1) {
      const first = slot * CORNERS_PER_TRACER;
      if (this.ages[slot] < 0) {
        // a strip of no size draws nothing
        for (let corner = 0; corner < CORNERS_PER_TRACER; corner += 1) {
          vertices.setXYZ(first + corner, 0, 0, 0);
        }
        continue;
      }
      const head = this.to.fromArray(this.positions, slot * 3);
      const heading = this.travel.fromArray(this.velocities, slot * 3).normalize();
      const tail = this.from.copy(head).addScaledVector(heading, -TRACER_LENGTH_METERS);
      const range = this.toTarget.copy(eye).sub(head).length();
      const halfWidth = Math.max(TRACER_NARROWEST_METERS, range * TRACER_WIDTH_PER_METER_OF_RANGE) / 2;
      const across = this.scatter.crossVectors(heading, this.toTarget).setLength(halfWidth);

      vertices.setXYZ(first, tail.x - across.x, tail.y - across.y, tail.z - across.z);
      vertices.setXYZ(first + 1, tail.x + across.x, tail.y + across.y, tail.z + across.z);
      vertices.setXYZ(first + 2, head.x + across.x, head.y + across.y, head.z + across.z);
      vertices.setXYZ(first + 3, head.x - across.x, head.y - across.y, head.z - across.z);
    }
    vertices.needsUpdate = true;
  }

  private buildFlash(): THREE.Mesh {
    this.flash = new THREE.Mesh(
      this.trackGeometry(new THREE.IcosahedronGeometry(0.5, 0)),
      this.track(
        new THREE.MeshBasicMaterial({
          color: 0xffc36b,
          transparent: true,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
          toneMapped: false,
        })
      )
    );
    this.flash.visible = false;
    return this.flash;
  }

  private drawFlash(): void {
    if (!this.flash) {
      return;
    }
    this.flash.visible = this.firedSinceLastFrame;
    this.firedSinceLastFrame = false;
    if (this.flash.visible) {
      const [smallest, largest] = FLASH_METERS;
      this.flash.position.copy(this.muzzle);
      this.flash.scale.setScalar(THREE.MathUtils.lerp(smallest, largest, Math.random()));
      this.flash.rotation.set(Math.random() * Math.PI, Math.random() * Math.PI, 0);
    }
  }

  /**
   * In the scene rather than over the page: the camera moves after this
   * update, so a mark projected by hand would trail the bore by a frame.
   */
  private buildSight(): THREE.Sprite {
    this.freeSight = this.sightMaterial(paintSight());
    this.lockedSight = this.sightMaterial(paintLockedSight());
    this.sight = new THREE.Sprite(this.freeSight);
    this.sight.layers.set(OVERLAY_LAYER);
    this.sight.frustumCulled = false;
    this.sight.renderOrder = OVERLAY_RENDER_ORDER;
    return this.sight;
  }

  private sightMaterial(picture: HTMLCanvasElement): THREE.SpriteMaterial {
    const texture = this.trackTexture(new THREE.CanvasTexture(picture));
    texture.colorSpace = THREE.SRGBColorSpace;
    return this.track(
      new THREE.SpriteMaterial({
        map: texture,
        transparent: true,
        depthTest: false,
        depthWrite: false,
        sizeAttenuation: false,
        toneMapped: false,
        fog: false,
      })
    );
  }

  private drawSight(): void {
    if (!this.sight || !this.freeSight || !this.lockedSight) {
      return;
    }
    this.sight.visible = this.isSightShown && !this.aircraft.isWrecked;
    // without size attenuation a sprite is drawn as if it stood one meter from the camera,
    // so its size there is the tangent of the angle it should span
    if (this.heldTarget) {
      const viewHeightAtOneMeter =
        2 * Math.tan(THREE.MathUtils.degToRad(this.cameras.camera.fov) / 2);
      this.sight.material = this.lockedSight;
      this.sight.position.copy(this.heldTarget.hitCenter);
      this.sight.scale.setScalar(LOCKED_SIGHT_SHARE_OF_VIEW_HEIGHT * viewHeightAtOneMeter);
      return;
    }
    const flightSeconds = this.sightRangeMeters / M61.muzzleSpeedMps;
    const ringDegrees = this.lockConeDegrees > 0 ? this.lockConeDegrees : UNASSISTED_RING_DEGREES;
    this.sight.material = this.freeSight;
    this.sight.position
      .copy(this.muzzle)
      .addScaledVector(this.bore, this.sightRangeMeters)
      .addScaledVector(this.aircraftVelocity, flightSeconds)
      .addScaledVector(
        this.skywardAtTheGun,
        (-EARTH_GRAVITY_MPS2 * flightSeconds * flightSeconds) / 2
      );
    this.sight.scale.setScalar(
      Math.tan(THREE.MathUtils.degToRad(ringDegrees)) / RING_SHARE_OF_PICTURE
    );
  }
}

function paintSight(): HTMLCanvasElement {
  const canvas = document.createElement("canvas");
  canvas.width = SIGHT_TEXTURE_PIXELS;
  canvas.height = SIGHT_TEXTURE_PIXELS;
  const context = canvas.getContext("2d");
  if (!context) {
    return canvas;
  }
  const middle = SIGHT_TEXTURE_PIXELS / 2;
  const ring = SIGHT_TEXTURE_PIXELS * RING_SHARE_OF_PICTURE;
  context.strokeStyle = SIGHT_COLOR;
  context.fillStyle = SIGHT_COLOR;
  context.lineWidth = 5;
  context.shadowColor = "rgba(0, 0, 0, 0.7)";
  context.shadowBlur = 4;

  context.beginPath();
  context.arc(middle, middle, ring, 0, Math.PI * 2);
  context.stroke();
  context.beginPath();
  context.arc(middle, middle, 3, 0, Math.PI * 2);
  context.fill();

  const tickStart = ring - 16;
  const tickEnd = ring;
  [0, 90, 180, 270].forEach((degrees) => {
    const angle = THREE.MathUtils.degToRad(degrees);
    context.beginPath();
    context.moveTo(middle + Math.cos(angle) * tickStart, middle + Math.sin(angle) * tickStart);
    context.lineTo(middle + Math.cos(angle) * tickEnd, middle + Math.sin(angle) * tickEnd);
    context.stroke();
  });
  return canvas;
}

function paintLockedSight(): HTMLCanvasElement {
  const canvas = document.createElement("canvas");
  canvas.width = SIGHT_TEXTURE_PIXELS;
  canvas.height = SIGHT_TEXTURE_PIXELS;
  const context = canvas.getContext("2d");
  if (!context) {
    return canvas;
  }
  const middle = SIGHT_TEXTURE_PIXELS / 2;
  const reach = SIGHT_TEXTURE_PIXELS * 0.4;
  const arm = SIGHT_TEXTURE_PIXELS * 0.16;
  context.strokeStyle = LOCKED_COLOR;
  context.fillStyle = LOCKED_COLOR;
  context.lineWidth = 12;
  context.lineJoin = "miter";
  context.shadowColor = "rgba(0, 0, 0, 0.7)";
  context.shadowBlur = 6;

  [0, 90, 180, 270].forEach((degrees) => {
    context.save();
    context.translate(middle, middle);
    context.rotate(THREE.MathUtils.degToRad(degrees));
    context.beginPath();
    context.moveTo(-arm, -reach);
    context.lineTo(0, -reach + arm);
    context.lineTo(arm, -reach);
    context.stroke();
    context.restore();
  });
  context.beginPath();
  context.arc(middle, middle, 10, 0, Math.PI * 2);
  context.fill();
  return canvas;
}
