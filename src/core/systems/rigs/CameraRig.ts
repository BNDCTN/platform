import * as THREE from "three";

export default abstract class CameraRig {
  public abstract update(camera: THREE.PerspectiveCamera, deltaSeconds: number): void;

  public dispose(): void {}
}
