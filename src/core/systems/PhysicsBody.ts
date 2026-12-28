import * as THREE from "three";
import Ammo from "ammo.js";
import type GameObject from "@/core/GameObject";

// Ammo objects are manual-memory; never allocate one per frame.
const scratchVec = new Ammo.btVector3(0, 0, 0);

/** Opaque handle to a rigid body - game code talks THREE vectors, raw Ammo stays internal. */
export default class PhysicsBody {
  /** False while parked out of the dynamics world. @internal owned by PhysicsSystem */
  public enabled = true;

  constructor(
    /** Stable small id, used for numeric contact-pair keys. */
    public readonly id: number,
    /** @internal only PhysicsSystem and this wrapper may touch it */
    public readonly native: Ammo.btRigidBody,
    /** @internal owned by PhysicsSystem for disposal */
    public readonly shape: Ammo.btCollisionShape,
    /** @internal compound child shapes; Bullet does not free them with the parent */
    public readonly childShapes: Ammo.btCollisionShape[],
    /** @internal owned by PhysicsSystem for disposal */
    public readonly motionState: Ammo.btMotionState,
    public readonly object3d: THREE.Object3D,
    public readonly mass: number,
    public readonly entity?: GameObject
  ) {}

  public applyForce(force: THREE.Vector3): void {
    scratchVec.setValue(force.x, force.y, force.z);
    this.native.applyCentralForce(scratchVec);
  }

  public applyTorque(torque: THREE.Vector3): void {
    scratchVec.setValue(torque.x, torque.y, torque.z);
    this.native.applyTorque(scratchVec);
  }

  /** Sets velocity outright, for launching something rather than pushing it. */
  public setLinearVelocity(velocity: THREE.Vector3): void {
    scratchVec.setValue(velocity.x, velocity.y, velocity.z);
    this.native.setLinearVelocity(scratchVec);
    this.native.activate();
  }

  public getLinearVelocity(target: THREE.Vector3): THREE.Vector3 {
    const velocity = this.native.getLinearVelocity();
    return target.set(velocity.x(), velocity.y(), velocity.z());
  }
}
