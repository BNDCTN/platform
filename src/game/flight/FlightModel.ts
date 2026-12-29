import * as THREE from "three";
import { F16_MASS, FLIGHT_GRAVITY_Y } from "./constants";
import { EARTH_GRAVITY_MPS2 } from "./units";
import type PhysicsBody from "@/core/systems/PhysicsBody";

export interface FlightControls {
  /** +1 = nose up. */
  pitch: number;
  /** +1 = roll right. */
  roll: number;
  /** +1 = yaw right. */
  yaw: number;
}

// model-local axes: nose along +X, canopy along +Y, right wing along +Z
const FORWARD = new THREE.Vector3(1, 0, 0);
const UP = new THREE.Vector3(0, 1, 0);
const RIGHT = new THREE.Vector3(0, 0, 1);

/** Published F-16C figures. Everything aerodynamic below is derived from these. */
const REAL_F16 = {
  massKg: 12000,
  maxThrustNewtons: 131000,
  /** Rotation speed on takeoff, ~250 km/h. */
  rotationSpeedMps: 69,
  /** Angle of attack held through the takeoff rotation. */
  rotationAoaDegrees: 12,
  /** Beyond this the wing stops making lift and starts making drag. */
  stallAoaDegrees: 25,
  /** Level top speed at sea level, ~1470 km/h. */
  topSpeedMps: 408,
  cruiseSpeedMps: 222,
  maxLoadFactor: 9,
  /** Idle to full thrust; a jet engine does not snap to power. */
  spoolSecondsToFull: 3,
};

/**
 * The parts no published figure pins down, fixed by flying the model and
 * measuring. Control power is stated as a lever arm the aeroplane's weight acts
 * through, and stability as a time constant.
 */
const TUNING = {
  /** Induced drag as a share of parasitic drag, level flight at cruise. */
  inducedShareAtCruise: 0.13,
  /** A fuselage flying sideways is a flat plate, not a streamlined body. */
  crossFlowDragRatio: 60,
  pitchLeverMetres: 2.8,
  /** Measured at about 300 deg/s peak, close to the real aircraft's roll rate. */
  rollLeverMetres: 11.1,
  /** The rudder only trims the nose; turns are flown with bank and pull. */
  yawLeverMetres: 1.3,
  stabilitySeconds: 0.1,
  /** Engine spool-down once the throttle is released. */
  throttleDecayPerSecond: 0.15,
};

const WEIGHT = F16_MASS * Math.abs(FLIGHT_GRAVITY_Y);
const THRUST_TO_WEIGHT = REAL_F16.maxThrustNewtons / (REAL_F16.massKg * EARTH_GRAVITY_MPS2);
const ROTATION_SPEED = REAL_F16.rotationSpeedMps;
const TOP_SPEED = REAL_F16.topSpeedMps;
const CRUISE_SPEED = REAL_F16.cruiseSpeedMps;
const ROTATION_SIN = Math.sin(THREE.MathUtils.degToRad(REAL_F16.rotationAoaDegrees));
const STALL_SIN = Math.sin(THREE.MathUtils.degToRad(REAL_F16.stallAoaDegrees));

/**
 * Lift is proportional to airspeed squared AND to the angle of attack, which is
 * what makes g a consequence of flying rather than of a key being held. The
 * slope is calibrated so the plane leaves the ground at the real rotation speed
 * and rotation angle.
 */
const LIFT_SLOPE = WEIGHT / (ROTATION_SPEED * ROTATION_SPEED * ROTATION_SIN);
/** Drag equals full thrust at the real top speed, which is what caps the plane. */
const DRAG_COEFFICIENT = (WEIGHT * THRUST_TO_WEIGHT) / (TOP_SPEED * TOP_SPEED);
/**
 * Induced drag is the price of making lift: it grows with the square of lift
 * and falls with the square of speed. That is why a hard turn bleeds energy,
 * and why bleeding it slowly costs more than bleeding it fast.
 */
const INDUCED_DRAG_FACTOR =
  (TUNING.inducedShareAtCruise * DRAG_COEFFICIENT * CRUISE_SPEED ** 4) / (WEIGHT * WEIGHT);

/** Below this the airframe is standing still as far as the air is concerned. */
const STATIONARY_SPEED = 0.1;

export default class FlightModel {
  public maxThrust = WEIGHT * THRUST_TO_WEIGHT;
  public liftSlope = LIFT_SLOPE;
  public dragCoefficient = DRAG_COEFFICIENT;
  public inducedDragFactor = INDUCED_DRAG_FACTOR;
  public crossDragCoefficient = DRAG_COEFFICIENT * TUNING.crossFlowDragRatio;
  /** The airframe's structural ceiling; aerodynamics rarely reach it. */
  public maxLoadFactor = REAL_F16.maxLoadFactor;

  public pitchTorque = WEIGHT * TUNING.pitchLeverMetres;
  public rollTorque = WEIGHT * TUNING.rollLeverMetres;
  public yawTorque = WEIGHT * TUNING.yawLeverMetres;
  /** Control surfaces reach full effect at rotation speed (dynamic-pressure scaling). */
  public fullAuthoritySpeed = ROTATION_SPEED;
  /**
   * Static stability: the airflow pushes the nose back toward the velocity
   * vector. It scales with speed, so at cruise it is what stops the pilot from
   * forcing the fuselage far across its own flight path.
   */
  public weathervaneTorque = WEIGHT * TUNING.stabilitySeconds;

  public throttleChangePerSecond = 1 / REAL_F16.spoolSecondsToFull;
  public throttleDecayPerSecond = TUNING.throttleDecayPerSecond;

  private currentThrottle = 0;
  private currentLift = 0;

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

  /** Aerodynamic load in g - what the wing is pulling right now. */
  public get loadFactor(): number {
    return this.currentLift / WEIGHT;
  }

  public reset(): void {
    this.currentThrottle = 0;
    this.currentLift = 0;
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

  public applyForcesForFixedStep(body: PhysicsBody, controls: FlightControls): void {
    const rotation = body.object3d.quaternion;
    this.forward.copy(FORWARD).applyQuaternion(rotation);
    this.up.copy(UP).applyQuaternion(rotation);
    body.getLinearVelocity(this.velocity);
    const speed = this.velocity.length();
    // wings and control surfaces only work with airflow along the chord;
    // a flat fall is a stall - no lift, no authority, the plane drops like metal
    const forwardAirspeed = Math.max(0, this.velocity.dot(this.forward));

    this.applyAerodynamicForces(body, speed, forwardAirspeed);
    this.applyControlTorques(body, controls, rotation, speed, forwardAirspeed);
  }

  private applyAerodynamicForces(body: PhysicsBody, speed: number, forwardAirspeed: number): void {
    const lift = this.liftAt(speed, forwardAirspeed);
    this.currentLift = lift;

    this.force.copy(this.forward).multiplyScalar(this.maxThrust * this.currentThrottle);
    this.force.addScaledVector(this.up, lift);
    this.addDrag(speed, lift);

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
    forwardAirspeed: number
  ): void {
    const authority = Math.min(1, (forwardAirspeed / this.fullAuthoritySpeed) ** 2);
    const rightAxis = this.rightDirection.copy(RIGHT).applyQuaternion(rotation);

    this.torque
      .set(0, 0, 0)
      .addScaledVector(rightAxis, this.pitchTorque * authority * controls.pitch)
      .addScaledVector(this.forward, this.rollTorque * authority * controls.roll)
      // positive torque about up yaws left, hence the sign flip
      .addScaledVector(this.up, -this.yawTorque * authority * controls.yaw);

    if (speed > STATIONARY_SPEED) {
      this.velocityDirection.copy(this.velocity).multiplyScalar(1 / speed);
      this.torqueAxis.crossVectors(this.forward, this.velocityDirection);
      this.torque.addScaledVector(this.torqueAxis, this.weathervaneTorque * speed);
      // trim: the tail is set so the aeroplane settles at the angle of attack
      // that carries its weight, not at the zero-lift angle a weathervane finds
      this.torque.addScaledVector(
        rightAxis,
        this.weathervaneTorque * speed * this.trimSinAngleOfAttack(forwardAirspeed)
      );
    }
    body.applyTorque(this.torque);
  }

  /**
   * The angle of attack that carries the aeroplane's weight. Capped at the
   * takeoff angle: trim is a tail setting, not a stall command, and full
   * nose-down stick has to stay able to overcome it on the ground.
   */
  private trimSinAngleOfAttack(forwardAirspeed: number): number {
    if (forwardAirspeed < STATIONARY_SPEED) {
      return 0;
    }
    return Math.min(WEIGHT / (this.liftSlope * forwardAirspeed * forwardAirspeed), ROTATION_SIN);
  }

  /**
   * Lift from the angle between the fuselage and the airflow, capped by what the
   * airframe can take. Past the stall angle the wing sheds lift instead of
   * making more, which is what ends a turn pulled too hard.
   */
  private liftAt(speed: number, forwardAirspeed: number): number {
    if (speed <= STATIONARY_SPEED) {
      return 0;
    }
    const sinAngleOfAttack = -this.velocity.dot(this.up) / speed;
    const magnitude = Math.abs(sinAngleOfAttack);
    const effective =
      magnitude <= STALL_SIN
        ? sinAngleOfAttack
        : Math.sign(sinAngleOfAttack) * STALL_SIN * Math.max(0, 2 - magnitude / STALL_SIN);

    const lift = this.liftSlope * forwardAirspeed * forwardAirspeed * effective;
    const structuralLimit = this.maxLoadFactor * WEIGHT;
    return THREE.MathUtils.clamp(lift, -structuralLimit, structuralLimit);
  }

  /** Parasitic drag grows with speed; induced drag is the price of the lift being made. */
  private addDrag(speed: number, lift: number): void {
    if (speed < STATIONARY_SPEED) {
      return;
    }
    const parasitic = this.dragCoefficient * speed * speed;
    const induced = (this.inducedDragFactor * lift * lift) / (speed * speed);
    this.force.addScaledVector(this.velocity, -(parasitic + induced) / speed);
  }
}
