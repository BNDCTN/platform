import * as THREE from "three";
import GameObject from "@/core/GameObject";
import ContrailRibbon from "./ContrailRibbon";
import type F16 from "./F16";
import type CameraSystem from "@/core/systems/CameraSystem";

const VORTEX_ONSET_LOAD_FACTOR = 2.2;
const VORTEX_FULL_LOAD_FACTOR = 5.5;
const POWERED_TRAIL_STRENGTH = 0.4;

export default class Contrails extends GameObject {
  /** 1 in daylight. The trails are drawn unlit, so darkness has to be set by hand. */
  public brightness = 1;

  private readonly ribbons: ContrailRibbon[] = [];
  private readonly cameraPosition = new THREE.Vector3();

  constructor(
    private readonly f16: F16,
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
      ribbon.material.color.setScalar(this.brightness);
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
