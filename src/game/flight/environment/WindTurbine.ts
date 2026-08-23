import * as THREE from "three";
import GameObject from "@/core/GameObject";
import type PhysicsSystem from "@/core/systems/PhysicsSystem";

// offshore turbines at true scale: a 90 m tower with a 76 m rotor
const TOWER_HEIGHT = 90;
const BLADE_LENGTH = 36;
const BLADE_COUNT = 3;
const NACELLE_OFFSET_Z = 9;

export default class WindTurbine extends GameObject {
  public rotorSpeedRadiansPerSecond = 0.35;

  private rotor?: THREE.Group;

  constructor(
    private readonly physics: PhysicsSystem,
    private readonly basePosition: THREE.Vector3
  ) {
    super();
  }

  public init(): void {
    const towerMaterial = this.track(new THREE.MeshPhongMaterial({ color: 0xf2f2f2 }));
    const bladeMaterial = this.track(new THREE.MeshPhongMaterial({ color: 0xe8e8e8 }));

    const tower = new THREE.Mesh(
      this.trackGeometry(new THREE.CylinderBufferGeometry(2.2, 3.7, TOWER_HEIGHT, 12)),
      towerMaterial
    );
    tower.position.y = TOWER_HEIGHT / 2;
    this.enableShadows(tower);
    this.object3d.add(tower);

    const nacelle = new THREE.Mesh(
      this.trackGeometry(new THREE.BoxBufferGeometry(7.5, 7.5, 15)),
      towerMaterial
    );
    nacelle.position.set(0, TOWER_HEIGHT, 0);
    this.enableShadows(nacelle);
    this.object3d.add(nacelle);

    this.rotor = new THREE.Group();
    this.rotor.position.set(0, TOWER_HEIGHT, NACELLE_OFFSET_Z);
    const hub = new THREE.Mesh(
      this.trackGeometry(new THREE.SphereBufferGeometry(3, 12, 12)),
      bladeMaterial
    );
    this.enableShadows(hub);
    this.rotor.add(hub);

    for (let i = 0; i < BLADE_COUNT; i++) {
      const bladePivot = new THREE.Group();
      bladePivot.rotation.z = (i * 2 * Math.PI) / BLADE_COUNT;
      const blade = new THREE.Mesh(
        this.trackGeometry(new THREE.BoxBufferGeometry(2.2, BLADE_LENGTH, 1.1)),
        bladeMaterial
      );
      blade.position.y = BLADE_LENGTH / 2 + 2.2;
      this.enableShadows(blade);
      bladePivot.add(blade);
      this.rotor.add(bladePivot);
    }
    this.object3d.add(this.rotor);

    this.object3d.position.copy(this.basePosition);
    this.trackBody(
      this.physics,
      this.physics.createBoxBody(this.object3d, { entity: this }, tower)
    );
  }

  public update(deltaSeconds: number): void {
    if (this.rotor) {
      this.rotor.rotation.z += this.rotorSpeedRadiansPerSecond * deltaSeconds;
    }
  }

}
