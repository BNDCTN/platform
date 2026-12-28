import * as THREE from "three";
import GameObject from "@/core/GameObject";
import { MoveActions, PLAYER, SHOOTER_GRAVITY_Y } from "./constants";
import type PhysicsSystem from "@/core/systems/PhysicsSystem";
import type PhysicsBody from "@/core/systems/PhysicsBody";
import type InputSystem from "@/core/systems/InputSystem";

const UP = THREE.Object3D.DEFAULT_UP;
/** From the entity's origin, which is the middle of the collider, up to the eyes. */
const EYE_OFFSET = new THREE.Vector3(0, PLAYER.eyeHeightMetres - PLAYER.heightMetres / 2, 0);

const GRAVITY_MPS2 = -SHOOTER_GRAVITY_Y;
/** The speed that gravity alone uses up at the jump height; fixed steps land about 4 cm short of it. */
const JUMP_SPEED_MPS = Math.sqrt(2 * GRAVITY_MPS2 * PLAYER.jumpHeightMetres);
const STEPS_AT_REST_TO_BE_STANDING = 2;

/** A body with no looks of its own: in first person all you ever see of it is the blaster. */
export default class Player extends GameObject {
  private body?: PhysicsBody;
  private jumpRequested = false;
  private stepsAtRest = 0;

  private readonly forward = new THREE.Vector3();
  private readonly right = new THREE.Vector3();
  private readonly wishVelocity = new THREE.Vector3();
  private readonly velocity = new THREE.Vector3();
  private readonly groundVelocity = new THREE.Vector3();
  private readonly velocityChange = new THREE.Vector3();
  private readonly startCentre = new THREE.Vector3(
    PLAYER.start.x,
    PLAYER.start.y + PLAYER.heightMetres / 2,
    PLAYER.start.z
  );

  public static readonly eyeOffset: Readonly<THREE.Vector3> = EYE_OFFSET;

  /** `view` is what the player looks through: forward on the keys is wherever it faces. */
  constructor(
    private readonly physics: PhysicsSystem,
    private readonly input: InputSystem,
    private readonly view: THREE.Camera
  ) {
    super();
  }

  public init(): void {
    const { widthMetres, heightMetres } = PLAYER;
    const collider = new THREE.Mesh(
      this.trackGeometry(new THREE.BoxGeometry(widthMetres, heightMetres, widthMetres))
    );
    collider.visible = false;
    this.object3d.add(collider);
    this.object3d.position.copy(this.startCentre);

    this.body = this.trackBody(
      this.physics,
      this.physics.createBoxBody(
        this.object3d,
        {
          mass: PLAYER.massKg,
          // frictionless: speed is set outright every step, and grip would only
          // hang the player on a wall they run along
          friction: 0,
          restitution: 0,
          lockRotation: true,
          neverSleep: true,
          entity: this,
        },
        collider
      )
    );
  }

  public update(): void {
    // a frame holds no fixed step, or several, so the press is kept for the next one
    if (this.input.wasPressed(MoveActions.jump)) {
      this.jumpRequested = true;
    }
  }

  public fixedUpdate(deltaSeconds: number): void {
    if (!this.body) {
      return;
    }
    this.aimWishVelocity();
    this.body.getLinearVelocity(this.velocity);
    this.groundVelocity.set(this.velocity.x, 0, this.velocity.z);

    const isStanding = this.isStandingOnSomething(this.velocity.y, deltaSeconds);
    if (this.jumpRequested && isStanding) {
      this.velocity.y = JUMP_SPEED_MPS;
      this.stepsAtRest = 0;
    }
    // dropped whether or not it was used: a press in mid-air must not go off on landing
    this.jumpRequested = false;

    this.velocityChange
      .copy(this.wishVelocity)
      .sub(this.groundVelocity)
      .clampLength(0, PLAYER.accelerationMps2 * deltaSeconds);
    this.groundVelocity.add(this.velocityChange);

    // the vertical part is left to gravity and the floor
    this.velocity.set(this.groundVelocity.x, this.velocity.y, this.groundVelocity.z);
    this.body.setLinearVelocity(this.velocity);
  }

  /**
   * In free fall the vertical speed changes by a whole `g * dt` every step, so
   * it cannot sit within half of that of zero for two steps running. When it
   * does, something is holding the player up - floor, crate or critter alike,
   * with no ray to cast and no contact normal to ask for.
   */
  private isStandingOnSomething(verticalSpeedMps: number, deltaSeconds: number): boolean {
    const freeFallChangePerStep = GRAVITY_MPS2 * deltaSeconds;
    const isAtRest = Math.abs(verticalSpeedMps) < freeFallChangePerStep / 2;
    this.stepsAtRest = isAtRest ? this.stepsAtRest + 1 : 0;
    return this.stepsAtRest >= STEPS_AT_REST_TO_BE_STANDING;
  }

  public returnToStart(): void {
    if (this.body) {
      this.physics.resetBody(this.body, this.startCentre);
    }
  }

  public eyePosition(target: THREE.Vector3): THREE.Vector3 {
    return target.copy(this.object3d.position).add(EYE_OFFSET);
  }

  /** Where the keys say to go, along the ground, at running speed. */
  private aimWishVelocity(): void {
    this.view.getWorldDirection(this.forward).setY(0).normalize();
    this.right.crossVectors(this.forward, UP);

    this.wishVelocity
      .set(0, 0, 0)
      .addScaledVector(this.forward, this.input.axis(MoveActions.forward, MoveActions.back))
      .addScaledVector(this.right, this.input.axis(MoveActions.right, MoveActions.left))
      // a diagonal is two keys, not twice the speed
      .clampLength(0, 1)
      .multiplyScalar(PLAYER.runSpeedMps);
  }
}
