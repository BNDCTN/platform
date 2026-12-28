import * as THREE from "three";
import LowPolyObject, { Placement } from "./LowPolyObject";
import { ARENA, SUN_DIRECTION } from "./constants";
import { Random, between, seededRandom } from "./seededRandom";
import { PALISADE_LOG } from "@/game/shooter/models/scenery";
import { facetedGround } from "@/game/shooter/models/ground";
import type PhysicsSystem from "@/core/systems/PhysicsSystem";

const SKY_COLOUR = 0x9bd8ff;
const HAZE_STARTS_METRES = 140;
const HAZE_COMPLETE_METRES = 560;

/**
 * Physical units with no tone mapping: the sky fill and the sun together must
 * not push a sunlit bright colour past white, or the paint clips to a flat patch.
 */
const SKY_FILL_INTENSITY = 1.5;
const SKY_FILL_COLOUR = 0xe3f4ff;
const GROUND_BOUNCE_COLOUR = 0x7fa05a;
const SUN_INTENSITY = 2.3;
const SUN_COLOUR = 0xfff2d6;
const SUN_DISTANCE_METRES = 80;
const SHADOW_HALF_EXTENT_METRES = 60;
const SHADOW_REACH_METRES = 200;
const SHADOW_MAP_TEXELS = 2048;
/**
 * One shadow texel is 120 m / 2048, about 6 cm. Sampling that far off the
 * surface stops a face lit at a grazing angle from shadowing itself in stripes.
 */
const SHADOW_NORMAL_BIAS_METRES = 0.06;

const MEADOW_SHADES: readonly [number, number] = [0x6dbb4a, 0x8fd45c];
const PLAIN_SHADES: readonly [number, number] = [0x62ad45, 0x7cc452];
/** Fine facets where the player walks, coarse ones out to where the haze swallows them. */
const MEADOW_HALF_EXTENT_METRES = 100;
const MEADOW_FACET_METRES = 3;
const PLAIN_HALF_EXTENT_METRES = 600;
const PLAIN_FACET_METRES = 40;
/** Under the meadow by more than depth precision resolves at the far end of the view. */
const PLAIN_DROP_METRES = 0.15;

const LOG_SPACING_METRES = 1;
const LOG_TALLNESS: readonly [number, number] = [0.92, 1.08];
const LOG_SHADE: readonly [number, number] = [0.75, 1];
const CORNER_POST_SCALE = 1.35;

const LAYOUT_SEED = 7;

/** Ground, palisade and light: everything the arena is, minus what you shoot at. */
export default class Arena extends LowPolyObject {
  constructor(
    private readonly physics: PhysicsSystem,
    private readonly scene: THREE.Scene
  ) {
    super();
  }

  public init(): void {
    const random = seededRandom(LAYOUT_SEED);
    this.scene.background = new THREE.Color(SKY_COLOUR);
    this.scene.fog = new THREE.Fog(SKY_COLOUR, HAZE_STARTS_METRES, HAZE_COMPLETE_METRES);

    const shell = [this.buildFloorCollider(), ...this.buildWallColliders()];
    this.object3d.add(...shell, ...this.buildGround(random), this.buildPalisade(random));
    this.lightIt();

    // one compound body for the whole shell, rather than five static bodies
    this.trackBody(
      this.physics,
      this.physics.createCompoundBoxBody(this.object3d, shell, {
        friction: 0.8,
        entity: this,
      })
    );
  }

  public dispose(): void {
    this.scene.background = null;
    this.scene.fog = null;
    super.dispose();
  }

  private buildFloorCollider(): THREE.Mesh {
    const { halfExtentMetres, floorThicknessMetres } = ARENA;
    // top face at y = 0, so everything above is stated in plain height
    return this.colliderBlock(
      new THREE.Vector3(halfExtentMetres * 2, floorThicknessMetres, halfExtentMetres * 2),
      new THREE.Vector3(0, -floorThicknessMetres / 2, 0)
    );
  }

  private buildWallColliders(): THREE.Mesh[] {
    const { halfExtentMetres, wallHeightMetres, wallThicknessMetres } = ARENA;
    const alongX = new THREE.Vector3(halfExtentMetres * 2, wallHeightMetres, wallThicknessMetres);
    const alongZ = new THREE.Vector3(wallThicknessMetres, wallHeightMetres, halfExtentMetres * 2);

    return [
      { size: alongX, x: 0, z: -halfExtentMetres },
      { size: alongX, x: 0, z: halfExtentMetres },
      { size: alongZ, x: -halfExtentMetres, z: 0 },
      { size: alongZ, x: halfExtentMetres, z: 0 },
    ].map(({ size, x, z }) =>
      this.colliderBlock(size, new THREE.Vector3(x, wallHeightMetres / 2, z))
    );
  }

  /**
   * Never drawn: the physics shell stays five plain boxes however the ground
   * and the palisade on top of it are dressed.
   */
  private colliderBlock(size: THREE.Vector3, centre: THREE.Vector3): THREE.Mesh {
    const block = new THREE.Mesh(
      this.trackGeometry(new THREE.BoxGeometry(size.x, size.y, size.z)),
      this.paint
    );
    block.position.copy(centre);
    block.visible = false;
    return block;
  }

  private buildGround(random: Random): THREE.Mesh[] {
    const meadow = this.groundMesh(
      MEADOW_HALF_EXTENT_METRES,
      MEADOW_FACET_METRES,
      MEADOW_SHADES,
      random
    );
    const plain = this.groundMesh(
      PLAIN_HALF_EXTENT_METRES,
      PLAIN_FACET_METRES,
      PLAIN_SHADES,
      random
    );
    plain.position.y = -PLAIN_DROP_METRES;
    return [meadow, plain];
  }

  private groundMesh(
    halfExtentMetres: number,
    facetMetres: number,
    shades: readonly [number, number],
    random: Random
  ): THREE.Mesh {
    const ground = new THREE.Mesh(
      this.trackGeometry(facetedGround(halfExtentMetres, facetMetres, shades, random)),
      this.paint
    );
    ground.receiveShadow = true;
    return ground;
  }

  /** A stake over every metre of the wall colliders, each a little different. */
  private buildPalisade(random: Random): THREE.InstancedMesh {
    const { halfExtentMetres } = ARENA;
    const stakesPerSide = Math.round((halfExtentMetres * 2) / LOG_SPACING_METRES);
    const alongSide = Array.from(
      { length: stakesPerSide },
      (_unused, stake) => -halfExtentMetres + (stake + 0.5) * LOG_SPACING_METRES
    );
    const corners = [-halfExtentMetres, halfExtentMetres];

    const stakes: Placement[] = [
      ...alongSide.map((x) => ({ x, z: -halfExtentMetres })),
      ...alongSide.map((x) => ({ x, z: halfExtentMetres })),
      ...alongSide.map((z) => ({ x: -halfExtentMetres, z })),
      ...alongSide.map((z) => ({ x: halfExtentMetres, z })),
    ].map((spot) => this.weathered(spot, random));
    const cornerPosts: Placement[] = corners.flatMap((x) =>
      corners.map((z) => ({ ...this.weathered({ x, z }, random), scale: CORNER_POST_SCALE }))
    );

    return this.scatter(PALISADE_LOG, [...stakes, ...cornerPosts]);
  }

  private weathered(spot: { x: number; z: number }, random: Random): Placement {
    return {
      ...spot,
      turnDegrees: between(random, 0, 360),
      tallness: between(random, ...LOG_TALLNESS),
      tint: new THREE.Color().setScalar(between(random, ...LOG_SHADE)),
    };
  }

  private lightIt(): void {
    this.object3d.add(
      new THREE.HemisphereLight(SKY_FILL_COLOUR, GROUND_BOUNCE_COLOUR, SKY_FILL_INTENSITY)
    );

    const sun = new THREE.DirectionalLight(SUN_COLOUR, SUN_INTENSITY);
    sun.position.copy(SUN_DIRECTION).multiplyScalar(SUN_DISTANCE_METRES);
    sun.castShadow = true;
    sun.shadow.mapSize.set(SHADOW_MAP_TEXELS, SHADOW_MAP_TEXELS);
    sun.shadow.camera.left = -SHADOW_HALF_EXTENT_METRES;
    sun.shadow.camera.right = SHADOW_HALF_EXTENT_METRES;
    sun.shadow.camera.top = SHADOW_HALF_EXTENT_METRES;
    sun.shadow.camera.bottom = -SHADOW_HALF_EXTENT_METRES;
    sun.shadow.camera.far = SHADOW_REACH_METRES;
    sun.shadow.normalBias = SHADOW_NORMAL_BIAS_METRES;
    this.object3d.add(sun, sun.target);
  }
}
