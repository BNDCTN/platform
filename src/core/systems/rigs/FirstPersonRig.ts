import * as THREE from "three";
import CameraRig from "./CameraRig";
import type InputSystem from "@/core/systems/InputSystem";

export interface FirstPersonRigOptions {
  /** From the anchor's origin to the eye, in meters. */
  eyeOffset: THREE.Vector3;
  lookSensitivity?: number;
  maxLookUpDegrees?: number;
  maxLookDownDegrees?: number;
}

const DEFAULT_LOOK_SENSITIVITY = 0.002;
/** Just short of straight up or down, where yaw stops meaning anything. */
const DEFAULT_MAX_LOOK_DEGREES = 89;

/**
 * The eyes of something that walks: looks with the mouse, stays on its anchor.
 *
 * Pinned, not eased. The anchor moves only on fixed steps and a drawn frame
 * holds one, two or none of them, so the view advances unevenly - but easing
 * toward the anchor was measured and did not even that out, it only trailed.
 * Evening it out is render interpolation, which belongs in the physics sync.
 */
export default class FirstPersonRig extends CameraRig {
  private yaw = 0;
  private pitch = 0;
  private syncedWithCamera = false;
  private readonly euler = new THREE.Euler(0, 0, 0, "YXZ");

  private readonly eyeOffset: THREE.Vector3;
  private readonly lookSensitivity: number;
  private readonly maxPitch: number;
  private readonly minPitch: number;

  constructor(
    private readonly input: InputSystem,
    private readonly anchor: THREE.Object3D,
    options: FirstPersonRigOptions
  ) {
    super();
    const {
      eyeOffset,
      lookSensitivity = DEFAULT_LOOK_SENSITIVITY,
      maxLookUpDegrees = DEFAULT_MAX_LOOK_DEGREES,
      maxLookDownDegrees = DEFAULT_MAX_LOOK_DEGREES,
    } = options;
    this.eyeOffset = eyeOffset.clone();
    this.lookSensitivity = lookSensitivity;
    this.maxPitch = THREE.MathUtils.degToRad(maxLookUpDegrees);
    this.minPitch = -THREE.MathUtils.degToRad(maxLookDownDegrees);
  }

  public update(camera: THREE.PerspectiveCamera): void {
    if (!this.syncedWithCamera) {
      this.adoptFacing(camera);
    }
    this.look(camera);
    camera.position.copy(this.anchor.position).add(this.eyeOffset);
  }

  /** Starts from wherever the game pointed the camera, rather than snapping to level. */
  private adoptFacing(camera: THREE.PerspectiveCamera): void {
    this.euler.setFromQuaternion(camera.quaternion);
    this.yaw = this.euler.y;
    this.pitch = this.euler.x;
    this.syncedWithCamera = true;
  }

  private look(camera: THREE.PerspectiveCamera): void {
    this.yaw -= this.input.mouseDeltaX * this.lookSensitivity;
    this.pitch = THREE.MathUtils.clamp(
      this.pitch - this.input.mouseDeltaY * this.lookSensitivity,
      this.minPitch,
      this.maxPitch
    );
    this.euler.set(this.pitch, this.yaw, 0);
    camera.quaternion.setFromEuler(this.euler);
  }
}
