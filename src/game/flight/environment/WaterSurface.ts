import * as THREE from "three";
import { Water } from "three/examples/jsm/objects/Water";
import GameObject from "@/core/GameObject";
import waterNormalsUrl from "@/assets/textures/waternormals.jpg";
import type AssetSystem from "@/core/systems/AssetSystem";
import type PhysicsSystem from "@/core/systems/PhysicsSystem";

// reaches past the camera far plane (20000) so its edge is never visible
const SURFACE_SIZE = 40000;
// a deep collider instead of a thin plane - fast falls would tunnel through a thin one
const COLLIDER_DEPTH = 200;

export default class WaterSurface extends GameObject {
  private water?: Water;

  constructor(
    private readonly assets: AssetSystem,
    private readonly physics: PhysicsSystem,
    private readonly sunDirection: THREE.Vector3
  ) {
    super();
  }

  public async init(): Promise<void> {
    const normals = await this.assets.loadTexture(waterNormalsUrl);
    normals.wrapS = THREE.RepeatWrapping;
    normals.wrapT = THREE.RepeatWrapping;

    this.water = new Water(this.trackGeometry(new THREE.PlaneBufferGeometry(SURFACE_SIZE, SURFACE_SIZE)), {
      textureWidth: 512,
      textureHeight: 512,
      waterNormals: normals,
      sunDirection: this.sunDirection.clone(),
      sunColor: 0xffffff,
      waterColor: 0x001e0f,
      distortionScale: 3.7,
      fog: false,
    });
    this.water.rotation.x = -Math.PI / 2;

    // r121 Water silently disables its mirror pass when the renderer uses tone
    // mapping. Hand the pass a facade that merely REPORTS NoToneMapping - the
    // real renderer state stays untouched (mutating it per frame forces three
    // to rebuild shader programs and collapses the frame rate)
    const water = this.water;
    const mirrorPass = water.onBeforeRender;
    // bound methods are cached: the mirror pass reads many renderer members every
    // frame, and binding on each access would allocate a closure per read
    const boundMethods = new Map<PropertyKey, unknown>();
    let rendererFacade: THREE.WebGLRenderer | undefined;
    water.onBeforeRender = (renderer, scene, camera, geometry, material, group) => {
      if (!rendererFacade) {
        rendererFacade = new Proxy(renderer, {
          get(target, property) {
            if (property === "toneMapping") {
              return THREE.NoToneMapping;
            }
            const value = Reflect.get(target, property);
            if (typeof value !== "function") {
              return value;
            }
            let bound = boundMethods.get(property);
            if (!bound) {
              bound = value.bind(target);
              boundMethods.set(property, bound);
            }
            return bound;
          },
        });
      }
      mirrorPass.call(water, rendererFacade, scene, camera, geometry, material, group);
    };

    this.object3d.add(this.water);

    const collider = new THREE.Mesh(
      this.trackGeometry(new THREE.BoxBufferGeometry(SURFACE_SIZE, COLLIDER_DEPTH, SURFACE_SIZE))
    );
    collider.visible = false;
    collider.position.y = -COLLIDER_DEPTH / 2;
    this.object3d.add(collider);

    this.trackBody(
      this.physics,
      this.physics.createBoxBody(this.object3d, { friction: 0.6, entity: this })
    );
  }

  public update(deltaSeconds: number): void {
    if (this.water) {
      (this.water.material as THREE.ShaderMaterial).uniforms["time"].value += deltaSeconds;
    }
  }

  public dispose(): void {
    // Water creates its own ShaderMaterial internally, outside our tracking
    if (this.water) {
      (this.water.material as THREE.ShaderMaterial).dispose();
    }
    super.dispose();
  }
}
