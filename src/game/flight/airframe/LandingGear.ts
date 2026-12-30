import * as THREE from "three";
import { createRayHit } from "@/core/systems/PhysicsSystem";
import { F16_MASS } from "@/game/flight/constants";
import { EARTH_GRAVITY_MPS2 } from "@/game/flight/units";
import type PhysicsSystem from "@/core/systems/PhysicsSystem";
import type PhysicsBody from "@/core/systems/PhysicsBody";

/** The entity origin is the model's belly; a real F-16 stands with it about this far off the ground. */
const BELLY_HEIGHT_AT_REST = 0.9;
/** Published tire sizes: mains 27.75 x 8.75 in, nose 18 x 5.7 in. */
const MAIN_WHEEL = { radius: 0.35, width: 0.22 };
const NOSE_WHEEL = { radius: 0.23, width: 0.145 };
/** Published stance: 4.0 m wheelbase, 2.36 m track. The mains sit just aft of the center of mass. */
const MAIN_AXLE_X = -0.45;
const NOSE_AXLE_X = 3.55;
const HALF_TRACK = 1.18;

const SUSPENSION = {
  staticDeflectionMeters: 0.2,
  /** Below 1 the strut overshoots once on touchdown and settles, as an oleo does. */
  dampingRatio: 0.6,
  /** The oleo bottoms out here; the spring keeps pushing, the wheel just stops rising. */
  travelMeters: 0.4,
};

/** Rubber on a dry steel deck. */
const TIRE = {
  sideGrip: 0.8,
  rollingResistance: 0.02,
  /** Anti-skid braking holds the tire just short of locking. */
  brakeGrip: 0.5,
  /** Grip builds up over this much slip instead of switching on, which keeps a parked airplane from chattering. */
  sideSlipForFullGripMps: 1,
  rollForFullDragMps: 0.5,
};

/** Published nose-wheel steering travel, either side. */
const STEERING = {
  maxDegrees: 32,
  fullBelowMps: 10,
  /** By rotation speed the wheel only nudges; the rudder has taken over. */
  minimalAboveMps: 45,
  minimalShare: 0.08,
};

const TRANSIT_SECONDS = 3;
/** Each ray starts this high above the belly, so no compression can put its start under the deck. */
const RAY_TOP_Y = 0.6;
const MIN_GROUND_NORMAL_UP = 0.5;
const FREE_SPIN_DECAY_PER_SECOND = 0.5;

const WEIGHT = F16_MASS * EARTH_GRAVITY_MPS2;
const WHEELBASE = NOSE_AXLE_X - MAIN_AXLE_X;
const NOSE_LOAD_SHARE = -MAIN_AXLE_X / WHEELBASE;
const MAIN_LOAD_SHARE = (1 - NOSE_LOAD_SHARE) / 2;

interface WheelDesign {
  radius: number;
  width: number;
  axleAtRest: THREE.Vector3;
  hinge: THREE.Vector3;
  stowedLegDirection: THREE.Vector3;
  loadShare: number;
  steers: boolean;
  braked: boolean;
}

const restingAxleY = (radius: number): number => radius - BELLY_HEIGHT_AT_REST;

const mainWheel = (side: 1 | -1): WheelDesign => ({
  ...MAIN_WHEEL,
  axleAtRest: new THREE.Vector3(MAIN_AXLE_X, restingAxleY(MAIN_WHEEL.radius), side * HALF_TRACK),
  hinge: new THREE.Vector3(MAIN_AXLE_X + 0.1, 0.3, side * 0.62),
  // swings forward and tucks inboard, into the fuselage under the wing root
  stowedLegDirection: new THREE.Vector3(0.95, 0.15, side * -0.15).normalize(),
  loadShare: MAIN_LOAD_SHARE,
  steers: false,
  braked: true,
});

const WHEEL_DESIGNS: readonly WheelDesign[] = [
  {
    ...NOSE_WHEEL,
    axleAtRest: new THREE.Vector3(NOSE_AXLE_X, restingAxleY(NOSE_WHEEL.radius), 0),
    hinge: new THREE.Vector3(NOSE_AXLE_X - 0.25, 0.18, 0),
    // swings aft, to lie under the intake duct
    stowedLegDirection: new THREE.Vector3(-1, 0.12, 0).normalize(),
    loadShare: NOSE_LOAD_SHARE,
    steers: true,
    braked: false,
  },
  mainWheel(-1),
  mainWheel(1),
];

const STRUT_PAINT = 0xe6e8ea;
const TIRE_RUBBER = 0x17181a;
const HUB_METAL = 0xbfc4c8;
const LEG_RADIUS = 0.055;
const BRACE_RADIUS = 0.03;
/** Six flats, so a turning wheel is seen to turn. */
const HUB_SIDES = 6;

const UNIT_DOWN = new THREE.Vector3(0, -1, 0);

interface Wheel {
  design: WheelDesign;
  stiffness: number;
  damping: number;
  rayLength: number;
  compression: number;
  grounded: boolean;
  spinRadians: number;
  spinRadiansPerSecond: number;
  tire: THREE.Group;
  leg: THREE.Mesh;
  brace: THREE.Mesh;
  braceAnchor: THREE.Vector3;
  /** Turns the standing leg into the stowed one. */
  fullStow: THREE.Quaternion;
}

export default class LandingGear {
  private readonly root = new THREE.Group();
  private readonly wheels: Wheel[];
  private readonly hit = createRayHit();
  private leverDown = true;
  private deployedFraction = 1;
  private steerRadians = 0;

  private readonly strutMaterial = new THREE.MeshStandardMaterial({
    color: STRUT_PAINT,
    roughness: 0.45,
    metalness: 0.2,
  });
  private readonly tireMaterial = new THREE.MeshStandardMaterial({
    color: TIRE_RUBBER,
    roughness: 0.95,
    metalness: 0,
  });
  private readonly hubMaterial = new THREE.MeshStandardMaterial({
    color: HUB_METAL,
    roughness: 0.4,
    metalness: 0.6,
  });
  private readonly ownedGeometries: THREE.BufferGeometry[] = [];

  private readonly up = new THREE.Vector3();
  private readonly forward = new THREE.Vector3();
  private readonly right = new THREE.Vector3();
  private readonly rayStart = new THREE.Vector3();
  private readonly rayEnd = new THREE.Vector3();
  private readonly contactOffset = new THREE.Vector3();
  private readonly contactVelocity = new THREE.Vector3();
  private readonly rolling = new THREE.Vector3();
  private readonly sideways = new THREE.Vector3();
  private readonly force = new THREE.Vector3();
  private readonly axle = new THREE.Vector3();
  private readonly stow = new THREE.Quaternion();
  private readonly legMiddle = new THREE.Vector3();
  private readonly strutSpan = new THREE.Vector3();

  /** Attach only after the airframe's collision hull is built, or the hull grows down to the tires. */
  constructor(
    private readonly physics: PhysicsSystem,
    airframeRoot: THREE.Object3D
  ) {
    this.wheels = WHEEL_DESIGNS.map((design) => this.buildWheel(design));
    airframeRoot.add(this.root);
    this.poseParts();
  }

  public get isLeverDown(): boolean {
    return this.leverDown;
  }

  /** 1 = down and locked, 0 = stowed. */
  public get deployment(): number {
    return this.deployedFraction;
  }

  public get hasWeightOnWheels(): boolean {
    return this.wheels.some((wheel) => wheel.grounded);
  }

  /** Refused on the ground: the airplane would drop onto its belly. */
  public toggle(): boolean {
    if (this.hasWeightOnWheels) {
      return false;
    }
    this.leverDown = !this.leverDown;
    return true;
  }

  public lockDown(): void {
    this.leverDown = true;
    this.deployedFraction = 1;
    this.wheels.forEach((wheel) => {
      wheel.compression = 0;
      wheel.grounded = false;
      wheel.spinRadiansPerSecond = 0;
    });
  }

  /** `steer`: +1 = right. `brake`: 0..1. */
  public fixedUpdate(deltaSeconds: number, body: PhysicsBody, steer: number, brake: number): void {
    this.moveTowardLever(deltaSeconds);
    const locked = this.deployedFraction === 1;

    const { position, quaternion } = body.object3d;
    this.up.set(0, 1, 0).applyQuaternion(quaternion);
    this.forward.set(1, 0, 0).applyQuaternion(quaternion);
    this.right.set(0, 0, 1).applyQuaternion(quaternion);
    this.steerRadians = THREE.MathUtils.degToRad(STEERING.maxDegrees) * steer * this.steeringShare(body);

    for (const wheel of this.wheels) {
      wheel.grounded = locked && this.pressOnGround(wheel, body, position, brake);
      if (!wheel.grounded) {
        wheel.compression = 0;
        wheel.spinRadiansPerSecond *= Math.max(0, 1 - FREE_SPIN_DECAY_PER_SECOND * deltaSeconds);
      }
      wheel.spinRadians += wheel.spinRadiansPerSecond * deltaSeconds;
    }
  }

  public update(): void {
    this.root.visible = this.deployedFraction > 0;
    if (this.root.visible) {
      this.poseParts();
    }
  }

  public dispose(): void {
    this.root.removeFromParent();
    this.ownedGeometries.forEach((geometry) => geometry.dispose());
    this.strutMaterial.dispose();
    this.tireMaterial.dispose();
    this.hubMaterial.dispose();
  }

  private moveTowardLever(deltaSeconds: number): void {
    const step = deltaSeconds / TRANSIT_SECONDS;
    this.deployedFraction = THREE.MathUtils.clamp(
      this.deployedFraction + (this.leverDown ? step : -step),
      0,
      1
    );
  }

  private steeringShare(body: PhysicsBody): number {
    const speed = body.getLinearVelocity(this.contactVelocity).length();
    return THREE.MathUtils.mapLinear(
      THREE.MathUtils.clamp(speed, STEERING.fullBelowMps, STEERING.minimalAboveMps),
      STEERING.fullBelowMps,
      STEERING.minimalAboveMps,
      1,
      STEERING.minimalShare
    );
  }

  /** True when the tire is on something. Applies the strut and tire forces for this step. */
  private pressOnGround(
    wheel: Wheel,
    body: PhysicsBody,
    bodyPosition: THREE.Vector3,
    brake: number
  ): boolean {
    const { design } = wheel;
    this.rayStart
      .set(design.axleAtRest.x, RAY_TOP_Y, design.axleAtRest.z)
      .applyQuaternion(body.object3d.quaternion)
      .add(bodyPosition);
    this.rayEnd.copy(this.rayStart).addScaledVector(this.up, -wheel.rayLength);

    if (!this.physics.raycast(this.rayStart, this.rayEnd, this.hit)) {
      return false;
    }
    const ground = this.hit.normal;
    if (ground.dot(this.up) < MIN_GROUND_NORMAL_UP) {
      return false;
    }

    wheel.compression = wheel.rayLength - this.hit.distance;
    this.contactOffset.subVectors(this.hit.point, bodyPosition);
    body.getVelocityAt(this.contactOffset, this.contactVelocity);

    const closingSpeed = -this.contactVelocity.dot(ground);
    const load = Math.max(0, wheel.stiffness * wheel.compression + wheel.damping * closingSpeed);

    this.rollingDirection(design, ground);
    this.sideways.crossVectors(ground, this.rolling);
    const rollSpeed = this.contactVelocity.dot(this.rolling);
    const sideSpeed = this.contactVelocity.dot(this.sideways);

    const sideGrip =
      TIRE.sideGrip * THREE.MathUtils.clamp(sideSpeed / TIRE.sideSlipForFullGripMps, -1, 1);
    const rollDrag =
      (TIRE.rollingResistance + (design.braked ? brake * TIRE.brakeGrip : 0)) *
      THREE.MathUtils.clamp(rollSpeed / TIRE.rollForFullDragMps, -1, 1);

    this.force
      .copy(ground)
      .multiplyScalar(load)
      .addScaledVector(this.sideways, -load * sideGrip)
      .addScaledVector(this.rolling, -load * rollDrag);
    body.applyForceAt(this.force, this.contactOffset);

    wheel.spinRadiansPerSecond = rollSpeed / design.radius;
    return true;
  }

  /** Leaves `rolling` as the way this wheel points, laid flat on the ground. */
  private rollingDirection(design: WheelDesign, ground: THREE.Vector3): void {
    this.rolling.copy(this.forward);
    if (design.steers) {
      this.rolling
        .multiplyScalar(Math.cos(this.steerRadians))
        .addScaledVector(this.right, Math.sin(this.steerRadians));
    }
    this.rolling.addScaledVector(ground, -this.rolling.dot(ground)).normalize();
  }

  private buildWheel(design: WheelDesign): Wheel {
    const stiffness = (design.loadShare * WEIGHT) / SUSPENSION.staticDeflectionMeters;
    const carriedMass = design.loadShare * F16_MASS;
    const damping = 2 * SUSPENSION.dampingRatio * Math.sqrt(stiffness * carriedMass);
    const fullyExtendedTireBottomY =
      design.axleAtRest.y - SUSPENSION.staticDeflectionMeters - design.radius;

    const tire = new THREE.Group();
    const rubber = new THREE.Mesh(
      this.own(new THREE.CylinderGeometry(design.radius, design.radius, design.width, 20)),
      this.tireMaterial
    );
    const hub = new THREE.Mesh(
      this.own(
        new THREE.CylinderGeometry(
          design.radius * 0.55,
          design.radius * 0.55,
          design.width * 1.06,
          HUB_SIDES
        )
      ),
      this.hubMaterial
    );
    // a cylinder stands along y; the axle runs along z
    [rubber, hub].forEach((part) => {
      part.rotation.x = Math.PI / 2;
      part.castShadow = true;
      tire.add(part);
    });

    const leg = this.buildStrut(LEG_RADIUS);
    const brace = this.buildStrut(BRACE_RADIUS);
    this.root.add(tire, leg, brace);

    return {
      design,
      stiffness,
      damping,
      rayLength: RAY_TOP_Y - fullyExtendedTireBottomY,
      compression: 0,
      grounded: false,
      spinRadians: 0,
      spinRadiansPerSecond: 0,
      tire,
      leg,
      brace,
      braceAnchor: design.hinge.clone().add(new THREE.Vector3(0.75, 0, 0)),
      fullStow: new THREE.Quaternion().setFromUnitVectors(
        design.axleAtRest.clone().sub(design.hinge).normalize(),
        design.stowedLegDirection
      ),
    };
  }

  /** One meter long, hanging down from its own origin, so placing it is a scale and a turn. */
  private buildStrut(radius: number): THREE.Mesh {
    const geometry = this.own(new THREE.CylinderGeometry(radius, radius, 1, 10));
    geometry.translate(0, -0.5, 0);
    const strut = new THREE.Mesh(geometry, this.strutMaterial);
    strut.castShadow = true;
    return strut;
  }

  private own<T extends THREE.BufferGeometry>(geometry: T): T {
    this.ownedGeometries.push(geometry);
    return geometry;
  }

  private poseParts(): void {
    for (const wheel of this.wheels) {
      const { design } = wheel;
      const lift =
        Math.min(wheel.compression, SUSPENSION.travelMeters) - SUSPENSION.staticDeflectionMeters;
      this.stow.identity().slerp(wheel.fullStow, 1 - this.deployedFraction);

      this.axle
        .copy(design.axleAtRest)
        .setY(design.axleAtRest.y + lift)
        .sub(design.hinge)
        .applyQuaternion(this.stow)
        .add(design.hinge);

      wheel.tire.position.copy(this.axle);
      wheel.tire.quaternion.copy(this.stow);
      if (design.steers) {
        wheel.tire.rotateY(-this.steerRadians);
      }
      wheel.tire.rotateZ(-wheel.spinRadians);

      this.placeStrut(wheel.leg, design.hinge, this.axle);
      this.legMiddle.copy(this.axle).add(design.hinge).multiplyScalar(0.5);
      this.placeStrut(wheel.brace, wheel.braceAnchor, this.legMiddle);
    }
  }

  private placeStrut(strut: THREE.Mesh, from: THREE.Vector3, to: THREE.Vector3): void {
    strut.position.copy(from);
    this.strutSpan.subVectors(to, from);
    strut.scale.y = this.strutSpan.length();
    strut.quaternion.setFromUnitVectors(UNIT_DOWN, this.strutSpan.normalize());
  }
}
