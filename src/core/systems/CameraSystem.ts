import * as THREE from "three";
import System from "./System";
import CameraRig from "./rigs/CameraRig";

export default class CameraSystem extends System {
  // aspect starts neutral; the host supplies the real viewport via Engine.resize
  public readonly camera = new THREE.PerspectiveCamera(60, 1, 0.1, 2000);

  private rig?: CameraRig;

  /**
   * How near and how far this world reaches. The ratio between the two is what
   * depth precision costs, so a game states its own rather than paying for a
   * range it never uses.
   */
  public setClipPlanes(near: number, far: number): void {
    this.camera.near = near;
    this.camera.far = far;
    this.camera.updateProjectionMatrix();
  }

  /**
   * The vertical angle of view. A narrow one flattens perspective, which is
   * what a view from far above wants; the default suits a cockpit or the eyes.
   */
  public setFieldOfView(verticalDegrees: number): void {
    this.camera.fov = verticalDegrees;
    this.camera.updateProjectionMatrix();
  }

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
