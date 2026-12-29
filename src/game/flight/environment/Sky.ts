import * as THREE from "three";
import { Sky as SkyShader } from "three/examples/jsm/objects/Sky";
import GameObject from "@/core/GameObject";

const SUN_ELEVATION_DEGREES = 18;
const SUN_AZIMUTH_DEGREES = 140;

export default class Sky extends GameObject {
  /** Shared with Lights and WaterSurface so sun, shadows, and glare agree. */
  public readonly sunDirection = new THREE.Vector3();

  constructor(private readonly scene: THREE.Scene) {
    super();
  }

  public init(): void {
    // the water's mirror pass reflects scene.background, not the sky dome -
    // without this the ocean reflects black at grazing angles
    this.scene.background = new THREE.Color(0xa8c8e0);

    const sky = new SkyShader();
    // walls at 9000: outside the playfield, inside the camera far plane (20000)
    sky.scale.setScalar(18000);
    this.trackGeometry(sky.geometry as THREE.BufferGeometry);
    this.track(sky.material);

    const uniforms = sky.material.uniforms;
    uniforms["turbidity"].value = 6;
    uniforms["rayleigh"].value = 1.3;
    uniforms["mieCoefficient"].value = 0.005;
    uniforms["mieDirectionalG"].value = 0.8;

    this.sunDirection.setFromSphericalCoords(
      1,
      THREE.MathUtils.degToRad(90 - SUN_ELEVATION_DEGREES),
      THREE.MathUtils.degToRad(SUN_AZIMUTH_DEGREES)
    );
    uniforms["sunPosition"].value.copy(this.sunDirection);

    this.object3d.add(sky);
  }

  public dispose(): void {
    this.scene.background = null;
    super.dispose();
  }
}
