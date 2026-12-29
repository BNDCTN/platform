import * as THREE from "three";
import System from "./System";
import CameraRig from "./rigs/CameraRig";

export default class CameraSystem extends System {
  // aspect starts neutral; the host supplies the real viewport via Engine.resize
  public readonly camera = new THREE.PerspectiveCamera(60, 1, 0.1, 20000);

  private rig?: CameraRig;

  public setRig(rig: CameraRig | undefined): void {
    this.rig?.dispose();
    this.rig = rig;
  }

  public update(deltaSeconds: number): void {
    this.rig?.update(this.camera, deltaSeconds);
  }

  public resize(width: number, height: number): void {
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
  }

  public dispose(): void {
    this.setRig(undefined);
  }
}
