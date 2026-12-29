import * as THREE from "three";
import LowPolyObject from "@/core/lowpoly/LowPolyObject";
import type InputSystem from "@/core/systems/InputSystem";
import type PhysicsBody from "@/core/systems/PhysicsBody";
import type PhysicsSystem from "@/core/systems/PhysicsSystem";
import { RULES } from "@/game/logistics/model/rules";
import { figureParts } from "@/game/logistics/models/figure";
import {
  CART,
  CART_SLOTS,
  LOGIST_LOOK,
  LOGIST_STANDS_AT,
} from "@/game/logistics/models/logist";
import Figure from "./Figure";
import { Actions, LOGIST } from "./constants";
import type { FloorPoint } from "./layout";
import { turnedToward } from "./turning";

const UP = THREE.Object3D.DEFAULT_UP;
/** A quarter turn in a quarter of a second: quick, but the cart is seen to swing round. */
const TURN_RATE_RADIANS_PER_SECOND = Math.PI * 2;
/** A quarter turn in a sixth of a second: the rack is faced before the arm is at its furthest. */
const FIGURE_TURN_RATE_RADIANS_PER_SECOND = Math.PI * 3;
const FACING_NORTH_RADIANS = Math.PI;

/**
 * The logist and the cart move as one. The body never turns, so the keys push
 * it along the world's own axes - north is up the screen - and only the model
 * swings round to face the way it is going.
 */
export default class Logist extends LowPolyObject {
  private body?: PhysicsBody;
  private readonly model = new THREE.Group();
  private figure?: Figure;
  private facingRadians = FACING_NORTH_RADIANS;
  private handlesAt?: FloorPoint;

  private readonly wishVelocity = new THREE.Vector3();
  private readonly velocity = new THREE.Vector3();
  private readonly groundVelocity = new THREE.Vector3();
  private readonly velocityChange = new THREE.Vector3();

  constructor(
    private readonly physics: PhysicsSystem,
    private readonly input: InputSystem
  ) {
    super();
  }

  public init(): void {
    const { colliderWidthMeters, colliderHeightMeters, massKg, start } = LOGIST;
    const collider = new THREE.Mesh(
      this.trackGeometry(
        new THREE.BoxGeometry(colliderWidthMeters, colliderHeightMeters, colliderWidthMeters)
      )
    );
    collider.visible = false;

    // only the figure is animated: the cylinders are drawn where the cart group says its
    // slots are, so the cart itself must never bob or lean
    this.figure = new Figure(
      figureParts(LOGIST_LOOK),
      (parts, castsShadows) => this.assemble(parts, { castsShadows }).root,
      "onHandle"
    );
    this.figure.root.position.set(...LOGIST_STANDS_AT);
    this.model.add(this.assemble(CART).root, this.figure.root);
    // the entity's origin is the middle of the collider; the model stands on the floor
    this.model.position.y = -colliderHeightMeters / 2;
    this.model.rotation.y = this.facingRadians;

    this.object3d.add(collider, this.model);
    this.object3d.position.set(start.x, colliderHeightMeters / 2, start.z);

    this.body = this.trackBody(
      this.physics,
      this.physics.createBoxBody(
        this.object3d,
        {
          mass: massKg,
          // speed is set outright every step; grip would only hang the cart on a wall it runs along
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

  public fixedUpdate(deltaSeconds: number): void {
    if (!this.body) {
      return;
    }
    this.wishVelocity
      .set(
        this.input.axis(Actions.moveEast, Actions.moveWest),
        0,
        this.input.axis(Actions.moveSouth, Actions.moveNorth)
      )
      // a diagonal is two keys, not twice the speed
      .clampLength(0, 1)
      .multiplyScalar(RULES.logistSpeedMps);

    this.body.getLinearVelocity(this.velocity);
    this.groundVelocity.set(this.velocity.x, 0, this.velocity.z);
    this.velocityChange
      .copy(this.wishVelocity)
      .sub(this.groundVelocity)
      .clampLength(0, LOGIST.accelerationMps2 * deltaSeconds);
    this.groundVelocity.add(this.velocityChange);

    // the vertical part is left to gravity and the floor
    this.velocity.set(this.groundVelocity.x, this.velocity.y, this.groundVelocity.z);
    this.body.setLinearVelocity(this.velocity);
  }

  public update(deltaSeconds: number): void {
    this.figure?.animate(deltaSeconds, this.groundVelocity.length());
    this.turnFigureToItsWork(deltaSeconds);
    if (this.wishVelocity.lengthSq() === 0) {
      return;
    }
    this.facingRadians = turnedToward(
      this.facingRadians,
      Math.atan2(this.wishVelocity.x, this.wishVelocity.z),
      TURN_RATE_RADIANS_PER_SECOND * deltaSeconds
    );
    this.model.rotation.y = this.facingRadians;
  }

  /** Only the figure turns to the rack: the cart stays put under the cylinders standing on it. */
  private turnFigureToItsWork(deltaSeconds: number): void {
    if (!this.figure) {
      return;
    }
    const awayFromHandle = this.handlesAt ? this.bearingTo(this.handlesAt) - this.facingRadians : 0;
    this.figure.root.rotation.y = turnedToward(
      this.figure.root.rotation.y,
      awayFromHandle,
      FIGURE_TURN_RATE_RADIANS_PER_SECOND * deltaSeconds
    );
  }

  private bearingTo(point: FloorPoint): number {
    const [, , behindCartMeters] = LOGIST_STANDS_AT;
    const figureX = this.object3d.position.x + Math.sin(this.facingRadians) * behindCartMeters;
    const figureZ = this.object3d.position.z + Math.cos(this.facingRadians) * behindCartMeters;
    return Math.atan2(point.x - figureX, point.z - figureZ);
  }

  /** Cylinders are handled only at a standstill, with no key still pushing the cart on. */
  public get isStanding(): boolean {
    return (
      this.wishVelocity.lengthSq() === 0 &&
      this.groundVelocity.lengthSq() < LOGIST.standingBelowMps * LOGIST.standingBelowMps
    );
  }

  /** Over the floor, as the last physics step left it. */
  public get floorVelocity(): Readonly<THREE.Vector3> {
    return this.groundVelocity;
  }

  /** Which way the cart's front points, as a turn about the vertical from south. */
  public get headingRadians(): number {
    return this.facingRadians;
  }

  /** 0 to 1 through moving one cylinder between the cart and the rack that stands at this point. */
  public showHandling(progress: number, rackAt?: FloorPoint): void {
    this.handlesAt = progress > 0 ? rackAt : undefined;
    if (this.figure) {
      this.figure.reach = progress;
    }
  }

  public cartSlotPosition(slotIndex: number, target: THREE.Vector3): THREE.Vector3 {
    return target
      .set(...CART_SLOTS[slotIndex])
      .applyAxisAngle(UP, this.facingRadians)
      .add(this.object3d.position)
      .setY(this.object3d.position.y + this.model.position.y + CART_SLOTS[slotIndex][1]);
  }
}
