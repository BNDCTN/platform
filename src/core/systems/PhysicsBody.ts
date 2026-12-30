import * as THREE from "three";
import Ammo from "ammo.js";
import type GameObject from "@/core/GameObject";

// Ammo objects are manual-memory; never allocate one per frame.
const scratchVec = new Ammo.btVector3(0, 0, 0);
const scratchOffset = new Ammo.btVector3(0, 0, 0);

/** Bullet's broadphase filter bits: which bodies and rays this one answers to. */
export interface CollisionFilter {
  group: number;
  mask: number;
}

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
    /** @internal re-applied by PhysicsSystem whenever the body re-enters the world */
    public readonly filter: CollisionFilter,
    public readonly entity?: GameObject
  ) {}

  public applyForce(force: THREE.Vector3): void {
    scratchVec.setValue(force.x, force.y, force.z);
    this.native.applyCentralForce(scratchVec);
  }

  /**
   * A force that does not act through the center of mass, so it also turns the
   * body - a wheel pushing up under one wing. `offsetFromCenter` is in world
   * axes, measured from the body's origin.
   */
  public applyForceAt(force: THREE.Vector3, offsetFromCenter: THREE.Vector3): void {
    scratchVec.setValue(force.x, force.y, force.z);
    scratchOffset.setValue(offsetFromCenter.x, offsetFromCenter.y, offsetFromCenter.z);
    this.native.applyForce(scratchVec, scratchOffset);
  }

  public applyTorque(torque: THREE.Vector3): void {
    scratchVec.setValue(torque.x, torque.y, torque.z);
    this.native.applyTorque(scratchVec);
  }

  public setLinearVelocity(velocity: THREE.Vector3): void {
    scratchVec.setValue(velocity.x, velocity.y, velocity.z);
    this.native.setLinearVelocity(scratchVec);
    this.native.activate();
  }

  public getLinearVelocity(target: THREE.Vector3): THREE.Vector3 {
    const velocity = this.native.getLinearVelocity();
    return target.set(velocity.x(), velocity.y(), velocity.z());
  }

  /** Radians per second about each world axis. */
  public getAngularVelocity(target: THREE.Vector3): THREE.Vector3 {
    const velocity = this.native.getAngularVelocity();
    return target.set(velocity.x(), velocity.y(), velocity.z());
  }

  /**
   * How fast a point fixed to the body is moving: the body's own velocity plus
   * what its spin adds at that distance. `offsetFromCenter` is in world axes.
   */
  public getVelocityAt(offsetFromCenter: THREE.Vector3, target: THREE.Vector3): THREE.Vector3 {
    const spin = this.native.getAngularVelocity();
    const spinX = spin.x();
    const spinY = spin.y();
    const spinZ = spin.z();
    const { x, y, z } = offsetFromCenter;
    const linear = this.native.getLinearVelocity();
    return target.set(
      linear.x() + spinY * z - spinZ * y,
      linear.y() + spinZ * x - spinX * z,
      linear.z() + spinX * y - spinY * x
    );
  }
}
