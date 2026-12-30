import * as THREE from "three";
import GameObject from "@/core/GameObject";
import { Recyclable } from "@/core/EntityPool";
import { PROJECTILE } from "./constants";
import { PLASMA_LIME } from "@/game/shooter/models/blaster";
import type PhysicsSystem from "@/core/systems/PhysicsSystem";
import type PhysicsBody from "@/core/systems/PhysicsBody";

const PARKED = new THREE.Vector3(0, -50, 0);

export default class Projectile extends GameObject implements Recyclable {
  private body?: PhysicsBody;

  constructor(private readonly physics: PhysicsSystem) {
    super();
  }

  public init(): void {
    const pellet = new THREE.Mesh(
      this.trackGeometry(
        new THREE.IcosahedronGeometry(PROJECTILE.radiusMeters)
      ),
      this.track(new THREE.MeshBasicMaterial({ color: PLASMA_LIME }))
    );
    this.object3d.add(pellet);
    this.object3d.position.copy(PARKED);

    // a box of the pellet's own size: a round this small and fast resolves no difference from a sphere
    this.body = this.trackBody(
      this.physics,
      this.physics.createBoxBody(this.object3d, {
        mass: PROJECTILE.massKg,
        restitution: 0.2,
        continuousCollision: PROJECTILE.continuousCollision,
        entity: this,
      })
    );
  }

  public recycle(): void {
    if (this.body) {
      this.physics.setBodyEnabled(this.body, true);
    }
  }

  public retire(): void {
    if (this.body) {
      this.physics.setBodyEnabled(this.body, false);
    }
  }

  /** Separate from `recycle`: the pool recycles a round before the caller can say where it goes. */
  public launch(from: THREE.Vector3, velocity: THREE.Vector3): void {
    if (!this.body) {
      return;
    }
    this.physics.resetBody(this.body, from);
    this.body.setLinearVelocity(velocity);
  }
}
