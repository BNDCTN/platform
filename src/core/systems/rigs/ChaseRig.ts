import * as THREE from "three";
import CameraRig from "./CameraRig";

export interface ChaseRigOptions {
  distanceBehind?: number;
  heightAbove?: number;
  stiffness?: number;
}

export default class ChaseRig extends CameraRig {
  public distanceBehind: number;
  public heightAbove: number;
  public stiffness: number;
  /** Which way the picture's top points. Write to it every frame in a world whose up depends on where you are. */
  public readonly up = new THREE.Vector3(0, 1, 0);

  private readonly desiredPosition = new THREE.Vector3();
  private snappedToTarget = false;

  constructor(
    private readonly target: THREE.Object3D,
    { distanceBehind = 150, heightAbove = 40, stiffness = 4 }: ChaseRigOptions = {}
  ) {
    super();
    this.distanceBehind = distanceBehind;
    this.heightAbove = heightAbove;
    this.stiffness = stiffness;
  }

  public update(camera: THREE.PerspectiveCamera, deltaSeconds: number): void {
    this.desiredPosition
      .set(-this.distanceBehind, this.heightAbove, 0)
      .applyQuaternion(this.target.quaternion)
      .add(this.target.position);

    if (!this.snappedToTarget) {
      camera.position.copy(this.desiredPosition);
      this.snappedToTarget = true;
    } else {
      camera.position.lerp(this.desiredPosition, 1 - Math.exp(-this.stiffness * deltaSeconds));
    }
    camera.up.copy(this.up);
    camera.lookAt(this.target.position);
  }
}
