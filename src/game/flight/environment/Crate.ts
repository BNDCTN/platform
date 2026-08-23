import * as THREE from "three";
import GameObject from "@/core/GameObject";
import type PhysicsSystem from "@/core/systems/PhysicsSystem";

/** Loose cargo box - the stackable obstacle the crate wall is built from. */
export default class Crate extends GameObject {
  constructor(
    private readonly physics: PhysicsSystem,
    private readonly position: THREE.Vector3,
    private readonly edgeLength: number,
    private readonly mass: number
  ) {
    super();
  }

  public init(): void {
    const mesh = new THREE.Mesh(
      this.trackGeometry(
        new THREE.BoxBufferGeometry(this.edgeLength, this.edgeLength, this.edgeLength)
      ),
      this.track(new THREE.MeshPhongMaterial({ color: Math.random() * 0xffffff }))
    );
    this.enableShadows(mesh);
    this.object3d.add(mesh);
    this.object3d.position.copy(this.position);

    this.trackBody(
      this.physics,
      this.physics.createBoxBody(this.object3d, { mass: this.mass, entity: this })
    );
  }
}
