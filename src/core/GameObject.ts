import * as THREE from "three";
// type-only: the instances are passed in, so no runtime dependency on the physics layer
import type PhysicsSystem from "./systems/PhysicsSystem";
import type PhysicsBody from "./systems/PhysicsBody";

interface TrackedBody {
  physics: PhysicsSystem;
  body: PhysicsBody;
}

export default abstract class GameObject {
  public readonly object3d: THREE.Object3D = new THREE.Group();

  private readonly trackedGeometries: THREE.BufferGeometry[] = [];
  private readonly trackedMaterials: THREE.Material[] = [];
  private readonly trackedTextures: THREE.Texture[] = [];
  private readonly trackedBodies: TrackedBody[] = [];

  public init(): Promise<void> | void {}

  /** Once per rendered frame. */
  public update(_deltaSeconds: number): void {}

  /** Once per fixed physics step - apply forces here, not in update. */
  public fixedUpdate(_deltaSeconds: number): void {}

  /** Overrides must call super.dispose() so tracked resources are released. */
  public dispose(): void {
    this.trackedBodies.forEach(({ physics, body }) => physics.removeBody(body));
    this.trackedGeometries.forEach((geometry) => geometry.dispose());
    this.trackedMaterials.forEach((material) => material.dispose());
    this.trackedTextures.forEach((texture) => texture.dispose());
    this.trackedBodies.length = 0;
    this.trackedGeometries.length = 0;
    this.trackedMaterials.length = 0;
    this.trackedTextures.length = 0;
  }

  protected trackBody(physics: PhysicsSystem, body: PhysicsBody): PhysicsBody {
    this.trackedBodies.push({ physics, body });
    return body;
  }

  protected track<T extends THREE.Material>(material: T): T {
    this.trackedMaterials.push(material);
    return material;
  }

  protected trackGeometry<T extends THREE.BufferGeometry>(geometry: T): T {
    this.trackedGeometries.push(geometry);
    return geometry;
  }

  protected trackTexture<T extends THREE.Texture>(texture: T): T {
    this.trackedTextures.push(texture);
    return texture;
  }

  protected enableShadows(mesh: THREE.Mesh): void {
    mesh.castShadow = true;
    mesh.receiveShadow = true;
  }
}
