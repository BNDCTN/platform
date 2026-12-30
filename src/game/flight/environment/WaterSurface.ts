import * as THREE from "three";
import { Water } from "three/examples/jsm/objects/Water";
import GameObject from "@/core/GameObject";
import waterNormalsUrl from "@/assets/textures/waternormals.jpg";
import type AssetSystem from "@/core/systems/AssetSystem";
import type PhysicsSystem from "@/core/systems/PhysicsSystem";
import { PLANET_CENTER, PLANET_RADIUS_METERS, seaUnder, skywardAt } from "@/game/flight/planet";

/**
 * Rings around the point under the eye, each this much farther out than the
 * last: under the eye a facet strays from the true sphere by a few centimeters,
 * so a hull's waterline does not wander as the eye moves.
 */
const FIRST_RING_DEGREES = 0.2;
const RING_GROWTH = 1.12;
const SECTORS = 128;
const MIRROR_PIXELS = 512;
const DEEP_WATER_COLOR = 0x266691;

/**
 * three's sea is written for a flat one: it reads its ripples by world x and
 * z, takes y for up and mirrors the scene in one plane. Its mirror is given the
 * plane touching the planet under the eye, and these rewrites make it read
 * ripples across that plane.
 *
 * A release that words its shader differently fails the load here, rather than
 * quietly drawing a flat sea's shading on a ball.
 */
const SHADER_FOR_A_ROUND_SEA: ReadonlyArray<{ stage: "vertex" | "fragment"; from: string; to: string }> = [
  {
    stage: "vertex",
    from: "varying vec4 worldPosition;",
    to: "varying vec4 worldPosition;\nvarying vec2 acrossTheSea;",
  },
  {
    stage: "vertex",
    from: "worldPosition = mirrorCoord.xyzw;",
    to: "worldPosition = mirrorCoord.xyzw;\nacrossTheSea = position.xy;",
  },
  {
    stage: "fragment",
    from: "varying vec4 worldPosition;",
    to: [
      "varying vec4 worldPosition;",
      "varying vec2 acrossTheSea;",
      "uniform vec3 planetCenter;",
      "uniform vec3 seaEast;",
      "uniform vec3 seaNorth;",
      "uniform vec2 rippleDrift[4];",
    ].join("\n"),
  },
  {
    stage: "fragment",
    from: "vec2 uv0 = ( uv / 103.0 ) + vec2(time / 17.0, time / 29.0);",
    to: "vec2 uv0 = ( uv / 103.0 ) + rippleDrift[0] + vec2(time / 17.0, time / 29.0);",
  },
  {
    stage: "fragment",
    from: "vec2 uv1 = uv / 107.0-vec2( time / -19.0, time / 31.0 );",
    to: "vec2 uv1 = uv / 107.0 + rippleDrift[1] - vec2( time / -19.0, time / 31.0 );",
  },
  {
    stage: "fragment",
    from: "vec2 uv2 = uv / vec2( 8907.0, 9803.0 ) + vec2( time / 101.0, time / 97.0 );",
    to: "vec2 uv2 = uv / vec2( 8907.0, 9803.0 ) + rippleDrift[2] + vec2( time / 101.0, time / 97.0 );",
  },
  {
    stage: "fragment",
    from: "vec2 uv3 = uv / vec2( 1091.0, 1027.0 ) - vec2( time / 109.0, time / -113.0 );",
    to: "vec2 uv3 = uv / vec2( 1091.0, 1027.0 ) + rippleDrift[3] - vec2( time / 109.0, time / -113.0 );",
  },
  {
    stage: "fragment",
    from: "vec4 noise = getNoise( worldPosition.xz * size );",
    to: "vec4 noise = getNoise( acrossTheSea * size );",
  },
  {
    stage: "fragment",
    from: "vec3 surfaceNormal = normalize( noise.xzy * vec3( 1.5, 1.0, 1.5 ) );",
    to: [
      "vec3 ripple = normalize( noise.xzy * vec3( 1.5, 1.0, 1.5 ) );",
      "vec3 seaNormal = normalize( worldPosition.xyz - planetCenter );",
      "vec3 surfaceNormal = normalize( ripple.x * seaEast + ripple.y * seaNormal + ripple.z * seaNorth );",
      // the water's own color is daylight scattered back out of it; none of it is left at night
      "float daylight = max( smoothstep( -0.1, 0.25, dot( seaNormal, sunDirection ) ), 0.07 );",
    ].join("\n"),
  },
  {
    // the full moon stands opposite the sun and glitters on the night sea as the sun does by day
    stage: "fragment",
    from: "float distance = length(worldToEye);",
    to: [
      "float distance = length(worldToEye);",
      "float towardMoonGlint = max( 0.0, dot( eyeDirection, normalize( reflect( sunDirection, surfaceNormal ) ) ) );",
      "specularLight += pow( towardMoonGlint, 100.0 ) * vec3( 0.5, 0.58, 0.75 );",
    ].join("\n"),
  },
  {
    stage: "fragment",
    from: "vec2 distortion = surfaceNormal.xz * ( 0.001 + 1.0 / distance ) * distortionScale;",
    to: "vec2 distortion = ripple.xz * ( 0.001 + 1.0 / distance ) * distortionScale;",
  },
  {
    // three's shadow lookup for every pixel of water was a fifth of the frame on an
    // integrated graphics card, and nothing here casts a shadow anyone could find on the sea
    stage: "fragment",
    from: "( sunColor * diffuseLight * 0.3 + scatter ) * getShadowMask()",
    // and its sunlit share is a white sheen that turns deep water gray from above; here the sun lights the water's own color
    to: "( waterColor * diffuseLight + scatter * daylight )",
  },
];

/** How far each of the shader's four ripple layers repeats, in meters, along the two axes it reads. */
const RIPPLE_TILES_METERS: ReadonlyArray<readonly [number, number]> = [
  [103, 103],
  [107, 107],
  [8907, 9803],
  [1091, 1027],
];

export default class WaterSurface extends GameObject {
  private water?: Water;

  private readonly underTheEye = new THREE.Vector3();
  private readonly skyward = new THREE.Vector3();
  private readonly facing = new THREE.Vector3();
  private readonly realign = new THREE.Quaternion();
  private readonly seaEast = new THREE.Vector3();
  private readonly seaNorth = new THREE.Vector3();
  private readonly moved = new THREE.Vector3();
  /** How far the grid has slid across the planet since the start, in meters along its own two axes. */
  private readonly slid = new THREE.Vector2();
  private readonly rippleDrift = RIPPLE_TILES_METERS.map(() => new THREE.Vector2());

  constructor(
    private readonly assets: AssetSystem,
    private readonly physics: PhysicsSystem,
    private readonly eye: THREE.Object3D,
    private readonly sunDirection: THREE.Vector3
  ) {
    super();
  }

  public async init(): Promise<void> {
    const normals = await this.assets.loadTexture(waterNormalsUrl);
    normals.wrapS = THREE.RepeatWrapping;
    normals.wrapT = THREE.RepeatWrapping;

    this.water = new Water(this.trackGeometry(buildSeaGrid()), {
      textureWidth: MIRROR_PIXELS,
      textureHeight: MIRROR_PIXELS,
      waterNormals: normals,
      sunDirection: this.sunDirection,
      sunColor: 0xffffff,
      waterColor: DEEP_WATER_COLOR,
      distortionScale: 3.7,
      // set by Sky before this is built; the far sea then fades into the haze instead of ending in a hard line
      fog: true,
    });
    this.rewriteForARoundSea(this.water.material as THREE.ShaderMaterial);
    // the grid is built facing +z, as three's sea expects of its plane; this stands it on top of the planet
    this.water.rotation.x = -Math.PI / 2;

    this.object3d.position.copy(PLANET_CENTER);
    this.object3d.add(this.water);
    this.trackBody(
      this.physics,
      this.physics.createSphereBody(this.object3d, PLANET_RADIUS_METERS, {
        friction: 0.6,
        entity: this,
      })
    );
    this.centerUnderTheEye();
  }

  public update(deltaSeconds: number): void {
    if (this.water) {
      (this.water.material as THREE.ShaderMaterial).uniforms["time"].value += deltaSeconds;
      this.centerUnderTheEye();
    }
  }

  public dispose(): void {
    // Water creates its own ShaderMaterial internally, outside our tracking
    if (this.water) {
      (this.water.material as THREE.ShaderMaterial).dispose();
    }
    super.dispose();
  }

  private rewriteForARoundSea(sea: THREE.ShaderMaterial): void {
    SHADER_FOR_A_ROUND_SEA.forEach(({ stage, from, to }) => {
      const source = stage === "vertex" ? sea.vertexShader : sea.fragmentShader;
      if (!source.includes(from)) {
        throw new Error(`three's Water ${stage} shader no longer contains: ${from}`);
      }
      const rewritten = source.replace(from, to);
      if (stage === "vertex") {
        sea.vertexShader = rewritten;
      } else {
        sea.fragmentShader = rewritten;
      }
    });
    sea.uniforms["planetCenter"] = { value: PLANET_CENTER };
    sea.uniforms["seaEast"] = { value: this.seaEast };
    sea.uniforms["seaNorth"] = { value: this.seaNorth };
    sea.uniforms["rippleDrift"] = { value: this.rippleDrift };
  }

  /**
   * The turn is the shortest one from where the grid was, so its axes are
   * carried along without twisting, and the ripples, read along them, only need
   * sliding back by how far the grid has moved.
   */
  private centerUnderTheEye(): void {
    const water = this.water;
    if (!water) {
      return;
    }
    skywardAt(this.eye.position, this.skyward);
    this.facing.set(0, 0, 1).applyQuaternion(water.quaternion);
    water.quaternion.premultiply(this.realign.setFromUnitVectors(this.facing, this.skyward)).normalize();
    // the entity's root is at the planet's center, so this is the grid's place under that root
    water.position.copy(seaUnder(this.eye.position, this.underTheEye)).sub(PLANET_CENTER);

    this.seaEast.set(1, 0, 0).applyQuaternion(water.quaternion);
    this.seaNorth.set(0, 1, 0).applyQuaternion(water.quaternion);
    this.moved.subVectors(this.skyward, this.facing).multiplyScalar(PLANET_RADIUS_METERS);
    this.slid.x += this.moved.dot(this.seaEast);
    this.slid.y += this.moved.dot(this.seaNorth);
    // each layer's slide is kept within one of its own tiles: the sum would lose its fine digits in a shader's float
    RIPPLE_TILES_METERS.forEach(([tileEast, tileNorth], layer) =>
      this.rippleDrift[layer].set((this.slid.x / tileEast) % 1, (this.slid.y / tileNorth) % 1)
    );
  }
}

/**
 * A whole sphere as rings around its top, which is put at the origin with the
 * sphere hanging below it along -z - where three's sea expects a plane facing +z.
 */
function buildSeaGrid(): THREE.BufferGeometry {
  const ringAngles = [0];
  let step = THREE.MathUtils.degToRad(FIRST_RING_DEGREES);
  while (ringAngles[ringAngles.length - 1] + step < Math.PI) {
    ringAngles.push(ringAngles[ringAngles.length - 1] + step);
    step *= RING_GROWTH;
  }
  ringAngles.push(Math.PI);

  const positions: number[] = [];
  const normals: number[] = [];
  ringAngles.forEach((fromTop) => {
    for (let sector = 0; sector < SECTORS; sector += 1) {
      const around = (sector / SECTORS) * Math.PI * 2;
      const outward = [Math.sin(fromTop) * Math.cos(around), Math.sin(fromTop) * Math.sin(around), Math.cos(fromTop)];
      normals.push(...outward);
      positions.push(
        outward[0] * PLANET_RADIUS_METERS,
        outward[1] * PLANET_RADIUS_METERS,
        (outward[2] - 1) * PLANET_RADIUS_METERS
      );
    }
  });

  const corners: number[] = [];
  for (let ring = 0; ring + 1 < ringAngles.length; ring += 1) {
    for (let sector = 0; sector < SECTORS; sector += 1) {
      const next = (sector + 1) % SECTORS;
      const inner = ring * SECTORS + sector;
      const innerNext = ring * SECTORS + next;
      const outer = (ring + 1) * SECTORS + sector;
      const outerNext = (ring + 1) * SECTORS + next;
      corners.push(inner, outer, outerNext, inner, outerNext, innerNext);
    }
  }

  const grid = new THREE.BufferGeometry();
  grid.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  grid.setAttribute("normal", new THREE.Float32BufferAttribute(normals, 3));
  grid.setIndex(corners);
  return grid;
}
