import * as THREE from "three";
import GameObject from "@/core/GameObject";
import { Recyclable } from "@/core/EntityPool";
import { PROJECTILE } from "./constants";
import { PLASMA_LIME } from "@/game/shooter/models/blaster";
import type PhysicsSystem from "@/core/systems/PhysicsSystem";
import type PhysicsBody from "@/core/systems/PhysicsBody";

/** Where an unused round waits: below the floor, with its body switched off anyway. */
const PARKED = new THREE.Vector3(0, -50, 0);

export default class Projectile extends GameObject implements Recyclable {
  private body?: PhysicsBody;

  constructor(private readonly physics: PhysicsSystem) {
    super();
  }

  public init(): void {
    const pellet = new THREE.Mesh(
      this.trackGeometry(
        // twenty faces and no more: a round is the same faceted stuff as everything it hits
        new THREE.IcosahedronGeometry(PROJECTILE.radiusMetres)
      ),
      this.track(new THREE.MeshBasicMaterial({ color: PLASMA_LIME }))
    );
    this.object3d.add(pellet);
    this.object3d.position.copy(PARKED);

    // a box collider of the pellet's own size: at this scale the difference from
    // a sphere is far below what a 85 m/s round resolves anyway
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

  /**
   * Aiming is separate from `recycle` on purpose: the pool hands an entity back
   * before the caller can say where it should go, so recycling only brings the
   * round to life and this points it.
   */
  public launch(from: THREE.Vector3, velocity: THREE.Vector3): void {
    if (!this.body) {
      return;
    }
    this.physics.resetBody(this.body, from);
    this.body.setLinearVelocity(velocity);
  }
}
