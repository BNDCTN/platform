import * as THREE from "three";
import GameObject from "@/core/GameObject";
import f16ModelUrl from "@/assets/models/unwrapF16_details.fbx";
import Afterburner from "@/game/flight/airframe/Afterburner";
import ControlSurfaces from "@/game/flight/airframe/ControlSurfaces";
import LandingGear from "@/game/flight/airframe/LandingGear";
import FlightModel from "./FlightModel";
import JetEngineSound from "./JetEngineSound";
import PilotControls from "./PilotControls";
import { F16_MASS, F16_SPAWN, FLIGHT_CONTEXT } from "./constants";
import { PLANET_CENTER, altitudeOf, chartFrameAt, skywardAt } from "./planet";
import { EARTH_GRAVITY_MPS2 } from "./units";
import type PhysicsSystem from "@/core/systems/PhysicsSystem";
import type AssetSystem from "@/core/systems/AssetSystem";
import type InputSystem from "@/core/systems/InputSystem";
import type AudioSystem from "@/core/systems/AudioSystem";
import type PhysicsBody from "@/core/systems/PhysicsBody";

/** Raw FBX is 1612 units nose to tail; a real F-16C is 15.06 m. */
const MODEL_SCALE = 15.06 / 1612.4;
/**
 * The FBX origin sits off to one side of the airframe. Measured: this shift
 * puts the fin, the nozzle and the midpoint between the wing roots on z = 0.
 */
const MODEL_CENTERING_Z = -0.985;

// measured off the mesh, not taken from the real aircraft: the entity origin is
// at the belly rather than on the fuselage axis, so the wing surface at the tip
// stands 1 m above it, and this model spans slightly less than a real F-16C
const WINGTIP_HEIGHT_Y = 1.0;
const WINGTIP_AFT_X = -1.05;
const WINGTIP_HALF_SPAN = 4.8;

const TRAIL_ORIGINS: ReadonlyArray<THREE.Vector3> = [
  new THREE.Vector3(WINGTIP_AFT_X, WINGTIP_HEIGHT_Y, WINGTIP_HALF_SPAN),
  new THREE.Vector3(WINGTIP_AFT_X, WINGTIP_HEIGHT_Y, -WINGTIP_HALF_SPAN),
];

/** The flaperons droop with the gear lever, as on the real airplane. */
const FLAP_TRANSIT_SECONDS = 2.5;
/**
 * An arresting wire stops a jet from 65 m/s in about 100 m; this is the steady
 * pull that does it, as an acceleration. Below the release speed the wire
 * has done its work and drops off the hook.
 */
const ARRESTING_DECELERATION_MPS2 = 24;
const WIRE_RELEASE_SPEED_MPS = 2;
/** Belly on the deck with the gear up: metal on steel, nothing like a rolling tire. */
const BELLY_FRICTION = 0.5;

export interface Attitude {
  /** By the chart: 0 = its -z, 90 = its +x, the way the carrier's bow points. */
  headingDegrees: number;
  /** Positive = nose up. */
  pitchDegrees: number;
  /** Negative = right wing down (matches the CCW horizon rotation in the ADI). */
  rollDegrees: number;
}

export default class F16 extends GameObject {
  public readonly flightModel = new FlightModel();
  public readonly pilot: PilotControls;

  private body?: PhysicsBody;
  private afterburner?: Afterburner;
  private surfaces?: ControlSurfaces;
  private gear?: LandingGear;
  private engineSound?: JetEngineSound;

  private readonly velocity = new THREE.Vector3();
  private readonly velocityBeforeStep = new THREE.Vector3();
  private hardestJoltSinceAsked = 0;
  private wrecked = false;
  private onTheWire = false;
  private readonly wirePull = new THREE.Vector3();
  private readonly forwardDirection = new THREE.Vector3();
  private readonly upDirection = new THREE.Vector3();
  private readonly rightDirection = new THREE.Vector3();
  private readonly turnFromLevel = new THREE.Quaternion();
  private readonly attitude: Attitude = { headingDegrees: 0, pitchDegrees: 0, rollDegrees: 0 };
  private readonly worldTrailOrigins = TRAIL_ORIGINS.map(() => new THREE.Vector3());

  constructor(
    private readonly physics: PhysicsSystem,
    private readonly assets: AssetSystem,
    private readonly input: InputSystem,
    private readonly audio: AudioSystem
  ) {
    super();
    this.pilot = new PilotControls(input);
  }

  public async init(): Promise<void> {
    const airframe = await this.loadAirframe();
    this.surfaces = new ControlSurfaces(airframe, this.object3d);
    this.object3d.position.copy(F16_SPAWN);

    this.body = this.trackBody(
      this.physics,
      this.physics.createConvexHullBody(this.object3d, {
        mass: F16_MASS,
        friction: BELLY_FRICTION,
        linearDamping: 0.01,
        angularDamping: 0.9,
        neverSleep: true,
        // at cruise the jet covers more than a crate's width per physics step
        continuousCollision: { motionThreshold: 3.7, sphereRadius: 1.9 },
        // the gear's rays start inside this hull
        unseenByRays: true,
        entity: this,
      })
    );

    // after the hull: it is measured from every mesh under the root, and with
    // the gear and the plume in it the airplane would rest on its hull instead
    this.gear = new LandingGear(this.physics, this.object3d);
    this.afterburner = new Afterburner(this.object3d);
    this.flightModel.flapSetting = 1;
    this.flightModel.gearExtension = 1;

    const graph = this.audio.graph;
    if (graph) {
      this.engineSound = new JetEngineSound(graph.context, graph.destination);
    }
  }

  public update(deltaSeconds: number): void {
    const flying = this.input.hasContext(FLIGHT_CONTEXT) && !this.wrecked;
    if (flying) {
      this.pilot.update(deltaSeconds);
      if (this.input.wasPressed("gearToggle")) {
        this.gear?.toggle();
      }
    } else {
      this.pilot.center();
    }

    this.surfaces?.update(deltaSeconds, {
      pitch: this.pilot.pitch,
      roll: this.pilot.roll,
      yaw: this.pilot.yaw,
      flaps: this.flightModel.flapSetting,
      angleOfAttackDegrees: this.flightModel.angleOfAttackDegrees,
    });
    this.gear?.update();
    this.afterburner?.update(deltaSeconds, this.throttle);
    this.engineSound?.update(this.throttle, this.speed);
  }

  public fixedUpdate(deltaSeconds: number): void {
    if (!this.body || !this.gear || this.wrecked) {
      return;
    }
    this.noteJolt(this.body);
    const flying = this.input.hasContext(FLIGHT_CONTEXT);
    this.moveFlapsWithGearLever(deltaSeconds);
    this.flightModel.gearExtension = this.gear.deployment;
    this.flightModel.weightOnWheels = this.gear.hasWeightOnWheels;
    this.gear.fixedUpdate(
      deltaSeconds,
      this.body,
      this.pilot.yaw,
      flying && this.input.isDown("wheelBrakes") ? 1 : 0
    );

    // nobody at the controls: the stick is centered and the engine holds its
    // setting rather than spooling down, so the plane keeps flying while you watch it
    if (this.onTheWire) {
      // a trap is flown at full power in case the hook skips; here the wire always holds, so the engine is cut
      this.flightModel.reset();
    } else if (flying) {
      this.flightModel.updateThrottle(this.input.axis("throttleUp", "throttleDown"), deltaSeconds);
    }
    this.tellTheFlightModelWhereUpIs(this.body);
    this.flightModel.applyForcesForFixedStep(this.body, this.pilot, deltaSeconds);
    if (this.onTheWire) {
      this.pullOnTheWire(this.body);
    }
  }

  public dispose(): void {
    this.engineSound?.dispose();
    this.afterburner?.dispose();
    this.gear?.dispose();
    this.surfaces?.dispose();
    super.dispose();
  }

  public respawn(): void {
    if (!this.body) {
      return;
    }
    this.wrecked = false;
    this.onTheWire = false;
    this.object3d.visible = true;
    this.physics.setBodyEnabled(this.body, true);
    this.physics.resetBody(this.body, F16_SPAWN);
    this.velocityBeforeStep.set(0, 0, 0);
    this.hardestJoltSinceAsked = 0;
    this.flightModel.reset();
    this.flightModel.flapSetting = 1;
    this.gear?.lockDown();
    this.pilot.center();
  }

  /** Gone from the world - no airframe, no forces, no collisions - until `respawn`. */
  public wreck(): void {
    if (!this.body || this.wrecked) {
      return;
    }
    this.wrecked = true;
    this.object3d.visible = false;
    this.physics.setBodyEnabled(this.body, false);
    this.flightModel.reset();
    this.pilot.center();
  }

  public catchWire(): void {
    this.onTheWire = true;
  }

  public get isOnTheWire(): boolean {
    return this.onTheWire;
  }

  public get isWrecked(): boolean {
    return this.wrecked;
  }

  /**
   * The largest change of velocity within one physics step since this was last
   * asked, in meters per second. Flying never changes it by more than a meter
   * or two per step; hitting something does.
   */
  public takeHardestJolt(): number {
    const jolt = this.hardestJoltSinceAsked;
    this.hardestJoltSinceAsked = 0;
    return jolt;
  }

  /** The returned vectors are reused. */
  public sampleTrailOrigins(): ReadonlyArray<THREE.Vector3> {
    // the renderer refreshes world matrices after this runs, so do it here
    this.object3d.updateWorldMatrix(true, false);
    TRAIL_ORIGINS.forEach((local, index) =>
      this.worldTrailOrigins[index].copy(local).applyMatrix4(this.object3d.matrixWorld)
    );
    return this.worldTrailOrigins;
  }

  public get loadFactor(): number {
    return this.flightModel.loadFactor;
  }

  public get throttle(): number {
    return this.flightModel.throttle;
  }

  public get speed(): number {
    return this.getVelocity(this.velocity).length();
  }

  public getVelocity(target: THREE.Vector3): THREE.Vector3 {
    return this.body && !this.wrecked ? this.body.getLinearVelocity(target) : target.set(0, 0, 0);
  }

  public get altitude(): number {
    return altitudeOf(this.object3d.position);
  }

  public get isGearDown(): boolean {
    return this.gear?.isLeverDown ?? false;
  }

  /** 1 = down and locked, 0 = stowed, in between while it travels. */
  public get gearDeployment(): number {
    return this.gear?.deployment ?? 0;
  }

  public get hasWeightOnWheels(): boolean {
    return this.gear?.hasWeightOnWheels ?? false;
  }

  /** Reuses one result object. */
  public getAttitude(): Attitude {
    const rotation = chartFrameAt(this.object3d.position, this.turnFromLevel)
      .invert()
      .multiply(this.object3d.quaternion);
    this.forwardDirection.set(1, 0, 0).applyQuaternion(rotation);
    this.rightDirection.set(0, 0, 1).applyQuaternion(rotation);
    this.upDirection.set(0, 1, 0).applyQuaternion(rotation);

    this.attitude.headingDegrees = THREE.MathUtils.euclideanModulo(
      THREE.MathUtils.radToDeg(Math.atan2(this.forwardDirection.x, -this.forwardDirection.z)),
      360
    );
    this.attitude.pitchDegrees = THREE.MathUtils.radToDeg(
      Math.asin(THREE.MathUtils.clamp(this.forwardDirection.y, -1, 1))
    );
    this.attitude.rollDegrees = THREE.MathUtils.radToDeg(
      Math.atan2(this.rightDirection.y, this.upDirection.y)
    );
    return this.attitude;
  }

  /** Returns the one mesh the model is made of. */
  private async loadAirframe(): Promise<THREE.Mesh> {
    const model = await this.assets.instantiateModel(f16ModelUrl);
    model.scale.setScalar(MODEL_SCALE);
    model.position.z = MODEL_CENTERING_Z;

    const meshes: THREE.Mesh[] = [];
    model.traverse((child) => {
      const mesh = child as THREE.Mesh;
      if (mesh.isMesh) {
        this.enableShadows(mesh);
        restoreAuthoredPaint(mesh);
        meshes.push(mesh);
      }
    });
    if (meshes.length !== 1) {
      throw new Error(
        `unwrapF16_details.fbx should hold one mesh, found ${meshes.length} - the control surfaces are cut from it`
      );
    }
    this.object3d.add(model);
    return meshes[0];
  }

  private tellTheFlightModelWhereUpIs(body: PhysicsBody): void {
    const skyward = skywardAt(this.object3d.position, this.flightModel.skyward);
    const climbRate = body.getLinearVelocity(this.velocity).dot(skyward);
    const speedAroundThePlanetSquared = this.velocity.lengthSq() - climbRate * climbRate;
    const metersFromCenter = this.object3d.position.distanceTo(PLANET_CENTER);
    this.flightModel.weightShare =
      1 - speedAroundThePlanetSquared / (EARTH_GRAVITY_MPS2 * metersFromCenter);
  }

  private pullOnTheWire(body: PhysicsBody): void {
    const speed = body.getLinearVelocity(this.wirePull).length();
    if (speed < WIRE_RELEASE_SPEED_MPS || !this.gear?.hasWeightOnWheels) {
      this.onTheWire = false;
      return;
    }
    body.applyForce(this.wirePull.multiplyScalar((-ARRESTING_DECELERATION_MPS2 * F16_MASS) / speed));
  }

  private noteJolt(body: PhysicsBody): void {
    body.getLinearVelocity(this.velocity);
    this.hardestJoltSinceAsked = Math.max(
      this.hardestJoltSinceAsked,
      this.velocity.distanceTo(this.velocityBeforeStep)
    );
    this.velocityBeforeStep.copy(this.velocity);
  }

  private moveFlapsWithGearLever(deltaSeconds: number): void {
    const step = deltaSeconds / FLAP_TRANSIT_SECONDS;
    this.flightModel.flapSetting = THREE.MathUtils.clamp(
      this.flightModel.flapSetting + (this.gear?.isLeverDown ? step : -step),
      0,
      1
    );
  }
}

/** AssetSystem hands out one cached model, so its materials are shared. */
const repaintedMaterials = new WeakSet<THREE.Material>();

/**
 * The FBX was authored before three turned color management on, when a
 * material color's stored numbers reached the shader as linear values. Reading
 * them back as linear keeps the paint the shade the model was built with; the
 * sRGB decode three now applies would otherwise halve it. Once per material:
 * reinterpreting an already-converted color would brighten it a second time.
 */
function restoreAuthoredPaint(mesh: THREE.Mesh): void {
  const materials = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
  for (const material of materials as THREE.MeshPhongMaterial[]) {
    if (repaintedMaterials.has(material)) {
      continue;
    }
    repaintedMaterials.add(material);
    reinterpretAsLinear(material.color);
    reinterpretAsLinear(material.specular);
  }
}

function reinterpretAsLinear(color?: THREE.Color): void {
  color?.setHex(color.getHex(THREE.SRGBColorSpace), THREE.LinearSRGBColorSpace);
}
