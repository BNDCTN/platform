import * as THREE from "three";
import { Water } from "three/examples/jsm/objects/Water";
import GameObject from "@/core/GameObject";
import waterNormalsUrl from "@/assets/textures/waternormals.jpg";
import type AssetSystem from "@/core/systems/AssetSystem";
import type PhysicsSystem from "@/core/systems/PhysicsSystem";

// reaches past the camera far plane so its edge is never visible
const SURFACE_SIZE = 11200;
// a deep collider instead of a thin plane - fast falls would tunnel through a thin one
const COLLIDER_DEPTH = 19;

export default class WaterSurface extends GameObject {
  private water?: Water;

  constructor(
    private readonly assets: AssetSystem,
    private readonly physics: PhysicsSystem,
    private readonly sunDirection: THREE.Vector3
  ) {
    super();
  }

  public async init(): Promise<void> {
    const normals = await this.assets.loadTexture(waterNormalsUrl);
    normals.wrapS = THREE.RepeatWrapping;
    normals.wrapT = THREE.RepeatWrapping;

    this.water = new Water(this.trackGeometry(new THREE.PlaneGeometry(SURFACE_SIZE, SURFACE_SIZE)), {
      textureWidth: 512,
      textureHeight: 512,
      waterNormals: normals,
      sunDirection: this.sunDirection.clone(),
      sunColor: 0xffffff,
      waterColor: 0x001e0f,
      distortionScale: 3.7,
      fog: false,
    });
    this.water.rotation.x = -Math.PI / 2;

    this.object3d.add(this.water);

    const collider = new THREE.Mesh(
      this.trackGeometry(new THREE.BoxGeometry(SURFACE_SIZE, COLLIDER_DEPTH, SURFACE_SIZE))
    );
    collider.visible = false;
    collider.position.y = -COLLIDER_DEPTH / 2;
    this.object3d.add(collider);

    this.trackBody(
      this.physics,
      this.physics.createBoxBody(this.object3d, { friction: 0.6, entity: this })
    );
  }

  public update(deltaSeconds: number): void {
    if (this.water) {
      (this.water.material as THREE.ShaderMaterial).uniforms["time"].value += deltaSeconds;
    }
  }

  public dispose(): void {
    // Water creates its own ShaderMaterial internally, outside our tracking
    if (this.water) {
      (this.water.material as THREE.ShaderMaterial).dispose();
    }
    super.dispose();
  }
}
