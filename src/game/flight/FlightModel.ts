import * as THREE from "three";
import { F16_MASS } from "./constants";
import { EARTH_GRAVITY_MPS2 } from "./units";
import type PhysicsBody from "@/core/systems/PhysicsBody";

export interface FlightControls {
  /** +1 = nose up. */
  pitch: number;
  /** +1 = roll right. */
  roll: number;
  /** +1 = yaw right. */
  yaw: number;
  limiterOff: boolean;
}

// model-local axes: nose along +X, canopy along +Y, right wing along +Z
const FORWARD = new THREE.Vector3(1, 0, 0);
const UP = new THREE.Vector3(0, 1, 0);
const RIGHT = new THREE.Vector3(0, 0, 1);

/** Published F-16C figures. Everything aerodynamic below is derived from these. */
const REAL_F16 = {
  massKg: 12000,
  maxThrustNewtons: 131000,
  wingAreaM2: 27.87,
  /** Clean and below the speed of sound, as a coefficient on the wing area. */
  zeroLiftDragCoefficient: 0.0175,
  rotationSpeedMps: 69,
  rotationAoaDegrees: 12,
  stallAoaDegrees: 25,
  /** Level, at sea level. */
  topSpeedMps: 408,
  maxLoadFactor: 9,
  /** The slowest the wing can still make the full 9 g. */
  cornerSpeedMps: 190,
  maxNegativeLoadFactor: 3,
  spoolSecondsToFull: 3,
};

const SEA_LEVEL = { airDensityKgPerM3: 1.225, speedOfSoundMps: 340 };
const WAVE_DRAG_MACH = { begins: 0.9, complete: 1.1 };

/**
 * No published figure pins these down: fixed by flying the model and measuring.
 * Control power is a lever arm the airplane's weight acts through, stability a time constant.
 */
const TUNING = {
  /** Sideways the fuselage is a flat plate: its drag as a multiple of the drag at top speed. */
  crossFlowDragRatio: 60,
  /** A game liberty, for braking belly-first: the real flight computer cannot be switched off in flight. */
  limiterOffAoaDegrees: 90,
  /** Measured at about 300 deg/s peak, close to the real aircraft's roll rate. */
  rollLeverMeters: 11.1,
  /** The rudder only trims the nose; turns are flown with bank and pull. */
  yawLeverMeters: 1.3,
  stabilitySeconds: 0.1,
  /** How many times harder than the airframe's own stability the flight computer holds the angle of attack asked of it. */
  computerStiffening: 2,
  /** Tail deflection per unit of angle-of-attack rate, so the nose arrives without bouncing. */
  computerSettlingSeconds: 0.5,
  throttleDecayPerSecond: 0.15,
  flapLiftAsAoaDegrees: 3,
  /** As multiples of the clean airframe's parasitic drag. */
  flapDragShare: 1.3,
  gearDragShare: 2.6,
};

const WEIGHT = F16_MASS * EARTH_GRAVITY_MPS2;
const THRUST_TO_WEIGHT = REAL_F16.maxThrustNewtons / (REAL_F16.massKg * EARTH_GRAVITY_MPS2);
const ROTATION_SPEED = REAL_F16.rotationSpeedMps;
const TOP_SPEED = REAL_F16.topSpeedMps;
const ROTATION_SIN = Math.sin(THREE.MathUtils.degToRad(REAL_F16.rotationAoaDegrees));
const STALL_SIN = Math.sin(THREE.MathUtils.degToRad(REAL_F16.stallAoaDegrees));
const FLAP_SIN = Math.sin(THREE.MathUtils.degToRad(TUNING.flapLiftAsAoaDegrees));

/** Calibrated so the plane leaves the ground at the real rotation speed and rotation angle. */
const LIFT_SLOPE = WEIGHT / (ROTATION_SPEED * ROTATION_SPEED * ROTATION_SIN);
/**
 * This wing, calibrated on the takeoff, makes more lift per degree than the real
 * one, so the limiter sits where the real airplane's envelope ends - 9 g at corner
 * speed - not at the stall angle, which lies well beyond it here.
 */
const LIMITER_AOA_DEGREES = THREE.MathUtils.radToDeg(
  Math.asin(
    (REAL_F16.maxLoadFactor * WEIGHT) / (LIFT_SLOPE * REAL_F16.cornerSpeedMps * REAL_F16.cornerSpeedMps)
  )
);
/** Drag equals full thrust at the real top speed, which is what caps the plane. */
const TOP_SPEED_DRAG_COEFFICIENT = (WEIGHT * THRUST_TO_WEIGHT) / (TOP_SPEED * TOP_SPEED);
/**
 * Below the speed of sound the airframe is far cleaner than that; the difference
 * is wave drag. One coefficient fitted to the top speed more than doubles the drag
 * at fighting speeds, and a turn cannot be held on full power.
 */
const SUBSONIC_DRAG_COEFFICIENT =
  REAL_F16.zeroLiftDragCoefficient * 0.5 * SEA_LEVEL.airDensityKgPerM3 * REAL_F16.wingAreaM2;

const STATIONARY_SPEED = 0.1;

export default class FlightModel {
  public maxThrust = WEIGHT * THRUST_TO_WEIGHT;
  public liftSlope = LIFT_SLOPE;
  public subsonicDragCoefficient = SUBSONIC_DRAG_COEFFICIENT;
  public topSpeedDragCoefficient = TOP_SPEED_DRAG_COEFFICIENT;
  public crossDragCoefficient = TOP_SPEED_DRAG_COEFFICIENT * TUNING.crossFlowDragRatio;
  public maxLoadFactor = REAL_F16.maxLoadFactor;
  public maxNegativeLoadFactor = REAL_F16.maxNegativeLoadFactor;
  public limiterAoaDegrees = LIMITER_AOA_DEGREES;
  public limiterOffAoaDegrees = TUNING.limiterOffAoaDegrees;
  public computerStiffening = TUNING.computerStiffening;
  public computerSettlingSeconds = TUNING.computerSettlingSeconds;

  public rollTorque = WEIGHT * TUNING.rollLeverMeters;
  public yawTorque = WEIGHT * TUNING.yawLeverMeters;
  public fullAuthoritySpeed = ROTATION_SPEED;
  /** The tail works against this same spring, so it also sets how briskly the nose answers the stick. */
  public weathervaneTorque = WEIGHT * TUNING.stabilitySeconds;

  public throttleChangePerSecond = 1 / REAL_F16.spoolSecondsToFull;
  public throttleDecayPerSecond = TUNING.throttleDecayPerSecond;

  /** 0 = clean wing, 1 = flaperons fully drooped. */
  public flapSetting = 0;
  /** 0 = stowed, 1 = down in the airflow. */
  public gearExtension = 0;
  /**
   * On its wheels the airplane takes no pitch trim: trimmed for flight, the tail
   * would lift the nosewheel long before the wing could carry anything.
   */
  public weightOnWheels = false;
  /** Kept current by the owner as the airplane moves around the planet. */
  public readonly skyward = new THREE.Vector3(0, 1, 0);
  /** What the wing still has to carry: going around a small planet, the rest is flung off, all of it at orbital speed. */
  public weightShare = 1;

  private currentThrottle = 0;
  private currentLift = 0;
  private currentSinAngleOfAttack = 0;
  private sinAngleOfAttackAtLastStep = 0;

  private readonly forward = new THREE.Vector3();
  private readonly up = new THREE.Vector3();
  private readonly velocity = new THREE.Vector3();
  private readonly velocityDirection = new THREE.Vector3();
  private readonly sideVelocity = new THREE.Vector3();
  private readonly force = new THREE.Vector3();
  private readonly torque = new THREE.Vector3();
  private readonly torqueAxis = new THREE.Vector3();
  private readonly rightDirection = new THREE.Vector3();

  public get throttle(): number {
    return this.currentThrottle;
  }

  public get loadFactor(): number {
    return this.currentLift / WEIGHT;
  }

  /** Positive with the nose above the flight path. */
  public get angleOfAttackDegrees(): number {
    return THREE.MathUtils.radToDeg(
      Math.asin(THREE.MathUtils.clamp(this.currentSinAngleOfAttack, -1, 1))
    );
  }

  public reset(): void {
    this.currentThrottle = 0;
    this.currentLift = 0;
    this.currentSinAngleOfAttack = 0;
    this.sinAngleOfAttackAtLastStep = 0;
  }

  public addThrottle(delta: number): void {
    this.currentThrottle = THREE.MathUtils.clamp(this.currentThrottle + delta, 0, 1);
  }

  /** control: +1 spool up, -1 spool down, 0 lets the engine decay toward idle. */
  public updateThrottle(control: number, deltaSeconds: number): void {
    if (control !== 0) {
      this.addThrottle(control * this.throttleChangePerSecond * deltaSeconds);
    } else {
      this.addThrottle(-this.throttleDecayPerSecond * deltaSeconds);
    }
  }

  public applyForcesForFixedStep(
    body: PhysicsBody,
    controls: FlightControls,
    deltaSeconds: number
  ): void {
    const rotation = body.object3d.quaternion;
    this.forward.copy(FORWARD).applyQuaternion(rotation);
    this.up.copy(UP).applyQuaternion(rotation);
    body.getLinearVelocity(this.velocity);
    const speed = this.velocity.length();
    // wings and control surfaces work only with airflow along the chord: a flat fall makes no lift and leaves no authority
    const forwardAirspeed = Math.max(0, this.velocity.dot(this.forward));

    this.applyAerodynamicForces(body, speed, forwardAirspeed);
    this.applyControlTorques(body, controls, rotation, speed, forwardAirspeed, deltaSeconds);
    this.sinAngleOfAttackAtLastStep = this.currentSinAngleOfAttack;
  }

  private applyAerodynamicForces(body: PhysicsBody, speed: number, forwardAirspeed: number): void {
    const lift = this.liftAt(speed, forwardAirspeed);
    this.currentLift = lift;

    this.force.copy(this.forward).multiplyScalar(this.maxThrust * this.currentThrottle);
    // along the airframe's own up, not square to the flight path: at an angle of
    // attack part of the lift points backward, and that part is the induced drag -
    // the price of a hard turn, growing with the square of the lift being made
    this.force.addScaledVector(this.up, lift);
    this.addParasiticDrag(speed);

    const alongForward = this.velocity.dot(this.forward);
    this.sideVelocity.copy(this.velocity).addScaledVector(this.forward, -alongForward);
    this.force.addScaledVector(
      this.sideVelocity,
      -this.crossDragCoefficient * this.sideVelocity.length()
    );
    body.applyForce(this.force);
  }

  private applyControlTorques(
    body: PhysicsBody,
    controls: FlightControls,
    rotation: THREE.Quaternion,
    speed: number,
    forwardAirspeed: number,
    deltaSeconds: number
  ): void {
    const authority = Math.min(1, (forwardAirspeed / this.fullAuthoritySpeed) ** 2);
    const rightAxis = this.rightDirection.copy(RIGHT).applyQuaternion(rotation);

    this.torque
      .set(0, 0, 0)
      .addScaledVector(this.forward, this.rollTorque * authority * controls.roll)
      // positive torque about up yaws left, hence the sign flip
      .addScaledVector(this.up, -this.yawTorque * authority * controls.yaw);

    if (speed > STATIONARY_SPEED) {
      this.velocityDirection.copy(this.velocity).multiplyScalar(1 / speed);
      this.torqueAxis.crossVectors(this.forward, this.velocityDirection);
      this.torque.addScaledVector(this.torqueAxis, this.weathervaneTorque * speed);
      // the tail is set so the airplane settles at the angle of attack asked of
      // it, not at the zero-lift angle a weathervane finds
      const asked = this.askedSinAngleOfAttack(controls, speed, forwardAirspeed, authority);
      this.torque.addScaledVector(
        rightAxis,
        this.weathervaneTorque * speed * this.tailSetFor(asked, deltaSeconds)
      );
    }
    body.applyTorque(this.torque);
  }

  /**
   * The stick does not move the tail, it asks the flight computer for an angle
   * of attack: hands off, the one that carries the weight; at the stop, as much
   * as the wing and the airframe can take at this speed.
   */
  private askedSinAngleOfAttack(
    controls: FlightControls,
    speed: number,
    forwardAirspeed: number,
    authority: number
  ): number {
    const handsOff = this.weightOnWheels ? 0 : this.trimSinAngleOfAttack(forwardAirspeed);
    const atTheStop =
      controls.pitch >= 0
        ? // on its wheels the airplane rotates for takeoff, it does not stand on its tail
          this.hardestPullSinAngleOfAttack(speed, controls.limiterOff && !this.weightOnWheels)
        : -this.sinAngleOfAttackWithin(this.maxNegativeLoadFactor, speed);
    return handsOff + authority * Math.abs(controls.pitch) * (atTheStop - handsOff);
  }

  private tailSetFor(askedSinAngleOfAttack: number, deltaSeconds: number): number {
    const short = askedSinAngleOfAttack - this.currentSinAngleOfAttack;
    const closingPerSecond =
      (this.currentSinAngleOfAttack - this.sinAngleOfAttackAtLastStep) / deltaSeconds;
    return (
      askedSinAngleOfAttack +
      this.computerStiffening * short -
      this.computerSettlingSeconds * closingPerSecond
    );
  }

  private hardestPullSinAngleOfAttack(speed: number, limiterOff: boolean): number {
    return limiterOff
      ? Math.sin(THREE.MathUtils.degToRad(this.limiterOffAoaDegrees))
      : this.sinAngleOfAttackWithin(this.maxLoadFactor, speed);
  }

  /** The computer's angle-of-attack limit, or the angle that makes this many g at this speed if that is less. */
  private sinAngleOfAttackWithin(loadFactor: number, speed: number): number {
    return Math.min(
      Math.sin(THREE.MathUtils.degToRad(this.limiterAoaDegrees)),
      (loadFactor * WEIGHT) / (this.liftSlope * speed * speed)
    );
  }

  /**
   * Carries only the share of the weight that presses across the wing at this
   * attitude: trimmed for the full weight, an airplane left alone in a climb
   * keeps pulling up into a loop. Capped at the takeoff angle so full nose-down
   * stick can still overcome it on the ground.
   */
  private trimSinAngleOfAttack(forwardAirspeed: number): number {
    if (forwardAirspeed < STATIONARY_SPEED) {
      return 0;
    }
    const weightAcrossWing = WEIGHT * this.weightShare * this.up.dot(this.skyward);
    const carriesWeight = weightAcrossWing / (this.liftSlope * forwardAirspeed * forwardAirspeed);
    // the flaps already carry part of the weight, so the wing needs that much less angle
    return THREE.MathUtils.clamp(
      carriesWeight - FLAP_SIN * this.flapSetting,
      -ROTATION_SIN,
      ROTATION_SIN
    );
  }

  /** Past the stall angle the wing sheds lift instead of making more. */
  private liftAt(speed: number, forwardAirspeed: number): number {
    if (speed <= STATIONARY_SPEED) {
      this.currentSinAngleOfAttack = 0;
      return 0;
    }
    const sinAngleOfAttack = -this.velocity.dot(this.up) / speed;
    this.currentSinAngleOfAttack = sinAngleOfAttack;
    const magnitude = Math.abs(sinAngleOfAttack);
    const effective =
      magnitude <= STALL_SIN
        ? sinAngleOfAttack
        : Math.sign(sinAngleOfAttack) * STALL_SIN * Math.max(0, 2 - magnitude / STALL_SIN);

    const lift =
      this.liftSlope *
      forwardAirspeed *
      forwardAirspeed *
      (effective + FLAP_SIN * this.flapSetting);
    const structuralLimit = this.maxLoadFactor * WEIGHT;
    return THREE.MathUtils.clamp(lift, -structuralLimit, structuralLimit);
  }

  private addParasiticDrag(speed: number): void {
    if (speed < STATIONARY_SPEED) {
      return;
    }
    const hangingInTheAirflow =
      TUNING.flapDragShare * this.flapSetting + TUNING.gearDragShare * this.gearExtension;
    const coefficient =
      this.cleanDragCoefficientAt(speed) + this.subsonicDragCoefficient * hangingInTheAirflow;
    this.force.addScaledVector(this.velocity, -coefficient * speed);
  }

  private cleanDragCoefficientAt(speed: number): number {
    const waveDragShare = THREE.MathUtils.smoothstep(
      speed / SEA_LEVEL.speedOfSoundMps,
      WAVE_DRAG_MACH.begins,
      WAVE_DRAG_MACH.complete
    );
    return THREE.MathUtils.lerp(
      this.subsonicDragCoefficient,
      this.topSpeedDragCoefficient,
      waveDragShare
    );
  }
}
