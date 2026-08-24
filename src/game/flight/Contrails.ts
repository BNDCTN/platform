import * as THREE from "three";
import GameObject from "@/core/GameObject";
import ContrailRibbon from "./ContrailRibbon";
import type F16 from "./F16";
import type CameraSystem from "@/core/systems/CameraSystem";

/** Tip vortices thicken as the wing works harder, and are dense well past level flight. */
const VORTEX_ONSET_LOAD_FACTOR = 2.2;
const VORTEX_FULL_LOAD_FACTOR = 5.5;
/** A thinner streamer that is simply there whenever the engine is pushing. */
const POWERED_TRAIL_STRENGTH = 0.4;

export default class Contrails extends GameObject {
  private readonly ribbons: ContrailRibbon[] = [];
  private readonly cameraPosition = new THREE.Vector3();

  constructor(
    private readonly f16: F16,
    // the rig behind the camera can change; the camera it points is the system's
    private readonly cameras: CameraSystem
  ) {
    super();
  }

  public init(): void {
    this.f16.sampleTrailOrigins().forEach(() => {
      const ribbon = new ContrailRibbon();
      this.object3d.add(ribbon.mesh);
      this.ribbons.push(ribbon);
    });
  }

  public update(deltaSeconds: number): void {
    this.cameras.camera.getWorldPosition(this.cameraPosition);
    const strength = this.trailStrength();
    const origins = this.f16.sampleTrailOrigins();

    this.ribbons.forEach((ribbon, index) => {
      if (strength > 0) {
        ribbon.emit(origins[index], strength);
      }
      ribbon.update(deltaSeconds, this.cameraPosition);
    });
  }

  public clear(): void {
    this.ribbons.forEach((ribbon) => ribbon.clear());
  }

  public dispose(): void {
    // each ribbon owns the buffers it built, so it releases them itself
    this.ribbons.forEach((ribbon) => ribbon.dispose());
    super.dispose();
  }

  private trailStrength(): number {
    const vortex = THREE.MathUtils.smoothstep(
      Math.abs(this.f16.loadFactor),
      VORTEX_ONSET_LOAD_FACTOR,
      VORTEX_FULL_LOAD_FACTOR
    );
    return Math.max(vortex, this.f16.throttle * POWERED_TRAIL_STRENGTH);
  }
}
