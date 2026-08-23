import * as THREE from "three";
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

export default class FlightModel {
  public maxThrust = 4200;
  public liftCoefficient = 0.09;
  // acts as trim: keep slightly above weight (mass * gravity) - level-ish cruise,
  // gentle climb after rotation; without a cap lift grows with v^2 forever
  public maxLift = 3300;
  public dragCoefficient = 0.028;
  // flat-plate drag for crosswise airflow: sideways skids brake far harder than
  // streamlined forward flight
  public crossDragCoefficient = 0.08;
  // angle-of-attack standin: lift dies once the plane skids ALONG its lift axis
  // (knife-edge drift), grows when airflow comes from the belly side
  public aoaLiftSlope = 3;
  public pitchTorque = 90000;
  public rollTorque = 90000;
  // rudder only fine-tunes the nose; real turns are made by banking and pulling
  public yawTorque = 18000;
  // pulling the stick raises the angle of attack: lift up to this many times maxLift,
  // which is what makes banked turns actually turn
  public maxLoadFactor = 3;
  // control surfaces reach full effect at this speed (dynamic-pressure scaling)
  public fullAuthoritySpeed = 180;
  // aerodynamic stability: how strongly the nose swings toward the velocity vector
  public weathervaneTorque = 600;
  public throttleChangePerSecond = 0.35;
  // engine spools down on its own when the throttle key is released (pedal feel)
  public throttleDecayPerSecond = 0.15;

  private currentThrottle = 0;

  private readonly forward = new THREE.Vector3();
  private readonly up = new THREE.Vector3();
  private readonly velocity = new THREE.Vector3();
  private readonly velocityDirection = new THREE.Vector3();
  private readonly sideVelocity = new THREE.Vector3();
  private readonly force = new THREE.Vector3();
  private readonly torque = new THREE.Vector3();
  private readonly torqueAxis = new THREE.Vector3();

  public get throttle(): number {
    return this.currentThrottle;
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

    const loadFactor = 1 + (this.maxLoadFactor - 1) * Math.max(0, controls.pitch);
    let aoaFactor = 1;
    if (speed > 1) {
      const liftAxisAlignment = this.velocity.dot(this.up) / speed;
      aoaFactor = THREE.MathUtils.clamp(1 - this.aoaLiftSlope * liftAxisAlignment, 0, 2.5);
    }
    const lift = Math.min(
      this.liftCoefficient * forwardAirspeed * forwardAirspeed * aoaFactor,
      this.maxLift * loadFactor
    );
    // induced drag: hard turns bleed speed
    const dragMultiplier = 1 + 0.5 * (loadFactor - 1);
    this.force.copy(this.forward).multiplyScalar(this.maxThrust * this.currentThrottle);
    this.force.addScaledVector(this.up, lift);
    this.force.addScaledVector(this.velocity, -this.dragCoefficient * dragMultiplier * speed);
    const alongForward = this.velocity.dot(this.forward);
    this.sideVelocity.copy(this.velocity).addScaledVector(this.forward, -alongForward);
    this.force.addScaledVector(
      this.sideVelocity,
      -this.crossDragCoefficient * this.sideVelocity.length()
    );
    body.applyForce(this.force);

    const controlAuthority = Math.min(1, (forwardAirspeed / this.fullAuthoritySpeed) ** 2);
    this.torque
      .set(0, 0, 0)
      .addScaledVector(
        this.torqueAxis.copy(RIGHT).applyQuaternion(rotation),
        this.pitchTorque * controlAuthority * controls.pitch
      )
      .addScaledVector(this.forward, this.rollTorque * controlAuthority * controls.roll)
      // positive torque about up yaws left, hence the sign flip
      .addScaledVector(this.up, -this.yawTorque * controlAuthority * controls.yaw);

    if (speed > 1) {
      this.velocityDirection.copy(this.velocity).multiplyScalar(1 / speed);
      this.torqueAxis.crossVectors(this.forward, this.velocityDirection);
      this.torque.addScaledVector(this.torqueAxis, this.weathervaneTorque * speed);
    }
    body.applyTorque(this.torque);
  }
}
