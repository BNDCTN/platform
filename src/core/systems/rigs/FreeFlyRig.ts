import * as THREE from "three";
import CameraRig from "./CameraRig";
import type InputSystem from "@/core/systems/InputSystem";

export const FreeFlyActions = {
  forward: "freeForward",
  back: "freeBack",
  left: "freeLeft",
  right: "freeRight",
  up: "freeUp",
  down: "freeDown",
} as const;

export default class FreeFlyRig extends CameraRig {
  public speed = 120;
  public lookSensitivity = 0.002;

  private yaw = 0;
  private pitch = 0;
  private syncedWithCamera = false;
  private readonly euler = new THREE.Euler(0, 0, 0, "YXZ");

  constructor(private readonly input: InputSystem) {
    super();
  }

  public update(camera: THREE.PerspectiveCamera, deltaSeconds: number): void {
    if (!this.syncedWithCamera) {
      this.euler.setFromQuaternion(camera.quaternion);
      this.yaw = this.euler.y;
      this.pitch = this.euler.x;
      this.syncedWithCamera = true;
    }

    this.yaw -= this.input.mouseDeltaX * this.lookSensitivity;
    this.pitch -= this.input.mouseDeltaY * this.lookSensitivity;
    this.pitch = THREE.MathUtils.clamp(this.pitch, -Math.PI / 2 + 0.01, Math.PI / 2 - 0.01);
    this.euler.set(this.pitch, this.yaw, 0);
    camera.quaternion.setFromEuler(this.euler);

    const move = this.speed * deltaSeconds;
    if (this.input.isDown(FreeFlyActions.forward)) camera.translateZ(-move);
    if (this.input.isDown(FreeFlyActions.back)) camera.translateZ(move);
    if (this.input.isDown(FreeFlyActions.left)) camera.translateX(-move);
    if (this.input.isDown(FreeFlyActions.right)) camera.translateX(move);
    if (this.input.isDown(FreeFlyActions.up)) camera.position.y += move;
    if (this.input.isDown(FreeFlyActions.down)) camera.position.y -= move;
  }
}
