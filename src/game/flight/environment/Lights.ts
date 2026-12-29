import * as THREE from "three";
import GameObject from "@/core/GameObject";

const SUN_DISTANCE = 560;
// three drops the legacy PI light multiplier since r155, so intensities are
// stated in the physical units the renderer now expects
const SKY_FILL_INTENSITY = 4.3;
const SUN_INTENSITY = 6.2;
// wide enough to cover the whole 333 m ship, not just the plane
const SHADOW_AREA = 243;

export default class Lights extends GameObject {
  private sun?: THREE.DirectionalLight;

  constructor(private readonly sunDirection: THREE.Vector3) {
    super();
  }

  public init(): void {
    // strong enough that shadowed faces stay readable, not black
    const hemisphere = new THREE.HemisphereLight(0xcfe0ff, 0x2e3d34, SKY_FILL_INTENSITY);

    this.sun = new THREE.DirectionalLight(0xfff1dc, SUN_INTENSITY);
    this.sun.position.copy(this.sunDirection).multiplyScalar(SUN_DISTANCE);
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.width = 4096;
    this.sun.shadow.mapSize.height = 4096;
    this.sun.shadow.camera.left = -SHADOW_AREA;
    this.sun.shadow.camera.right = SHADOW_AREA;
    this.sun.shadow.camera.top = SHADOW_AREA;
    this.sun.shadow.camera.bottom = -SHADOW_AREA;
    this.sun.shadow.camera.near = 1;
    this.sun.shadow.camera.far = SUN_DISTANCE * 2.5;
    this.sun.shadow.bias = -0.0003;

    this.object3d.add(hemisphere);
    this.object3d.add(this.sun);
    this.object3d.add(this.sun.target);
  }

  public dispose(): void {
    // the shadow map is a GPU render target that outlives the light otherwise
    this.sun?.shadow.map?.dispose();
    super.dispose();
  }
}
