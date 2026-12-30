import * as THREE from "three";
import GameObject from "@/core/GameObject";
import type PhysicsSystem from "@/core/systems/PhysicsSystem";

export default class Crate extends GameObject {
  constructor(
    private readonly physics: PhysicsSystem,
    private readonly position: THREE.Vector3,
    private readonly edgeLength: number,
    private readonly mass: number,
    private readonly color: number
  ) {
    super();
  }

  public init(): void {
    const mesh = new THREE.Mesh(
      this.trackGeometry(
        new THREE.BoxGeometry(this.edgeLength, this.edgeLength, this.edgeLength)
      ),
      this.track(new THREE.MeshLambertMaterial({ color: this.color }))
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
