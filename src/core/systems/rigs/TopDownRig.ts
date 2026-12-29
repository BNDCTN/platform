import * as THREE from "three";
import CameraRig from "./CameraRig";

export interface TopDownRigOptions {
  /** Above the horizon: 90 looks straight down. */
  tiltDegrees: number;
  /** From the camera to the point it follows. */
  distanceMeters: number;
  /** Time constant of the camera catching up with its target. */
  followLagSeconds?: number;
  /** What the view pulls back to while `isShowingOverview` is set. */
  overview?: TopDownOverview;
}

export interface TopDownOverview {
  center: THREE.Vector3;
  distanceMeters: number;
}

const DEFAULT_FOLLOW_LAG_SECONDS = 0.2;

/**
 * Looks down on a target from the south at a fixed tilt and never turns, so
 * north (-z) stays at the top of the screen and east (+x) on its right.
 *
 * Eased, unlike the first-person rig: the target is watched from far enough
 * away that trailing it reads as weight, and the easing also evens out a body
 * that only moves on fixed steps.
 */
export default class TopDownRig extends CameraRig {
  public isShowingOverview = false;

  private readonly towardCamera: THREE.Vector3;
  private readonly distanceMeters: number;
  private readonly followLagSeconds: number;
  private readonly overview?: TopDownOverview;

  private readonly focus = new THREE.Vector3();
  private currentDistanceMeters: number;
  private snappedToTarget = false;

  constructor(
    private readonly target: THREE.Object3D,
    options: TopDownRigOptions
  ) {
    super();
    const { tiltDegrees, distanceMeters, followLagSeconds, overview } = options;
    const tilt = THREE.MathUtils.degToRad(tiltDegrees);
    this.towardCamera = new THREE.Vector3(0, Math.sin(tilt), Math.cos(tilt));
    this.distanceMeters = distanceMeters;
    this.currentDistanceMeters = distanceMeters;
    this.followLagSeconds = followLagSeconds ?? DEFAULT_FOLLOW_LAG_SECONDS;
    this.overview = overview;
  }

  public update(camera: THREE.PerspectiveCamera, deltaSeconds: number): void {
    const overview = this.isShowingOverview ? this.overview : undefined;
    const wantedFocus = overview?.center ?? this.target.position;
    const wantedDistance = overview?.distanceMeters ?? this.distanceMeters;

    if (!this.snappedToTarget) {
      this.focus.copy(wantedFocus);
      this.currentDistanceMeters = wantedDistance;
      this.snappedToTarget = true;
    } else {
      const catchUp = 1 - Math.exp(-deltaSeconds / this.followLagSeconds);
      this.focus.lerp(wantedFocus, catchUp);
      this.currentDistanceMeters += (wantedDistance - this.currentDistanceMeters) * catchUp;
    }

    camera.position
      .copy(this.focus)
      .addScaledVector(this.towardCamera, this.currentDistanceMeters);
    camera.lookAt(this.focus);
  }
}
