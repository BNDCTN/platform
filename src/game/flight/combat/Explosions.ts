import * as THREE from "three";
import GameObject from "@/core/GameObject";
import { skywardAt } from "@/game/flight/planet";
import { EARTH_GRAVITY_MPS2 } from "@/game/flight/units";

interface ChunkRecipe {
  count: number;
  glows: boolean;
  colors: readonly number[];
  /** Meters across, when new. */
  size: readonly [number, number];
  /** Meters per second, outward. */
  speed: readonly [number, number];
  lifeSeconds: readonly [number, number];
  /** 1 falls like a stone, 0 hangs, negative rises like hot smoke. */
  gravityShare: number;
  /** Fraction of its speed lost each second. */
  dragPerSecond: number;
  /** Size at the end of its life, as a multiple of the start. */
  growth: number;
  upwardOnly?: boolean;
}

const FIRE = [0xffe9a8, 0xffb347, 0xff7a1a];
const SMOKE = [0x3a3a3a, 0x555555, 0x2a2a2a];
const SPRAY = [0xffffff, 0xdfeaf2];

export const BURSTS = {
  balloonPop: [
    { count: 22, glows: false, colors: [0xff7a1a, 0xffffff, 0xff7a1a], size: [0.5, 1.4], speed: [6, 18], lifeSeconds: [1.4, 2.6], gravityShare: 0.35, dragPerSecond: 2.2, growth: 0.2 },
    { count: 6, glows: true, colors: FIRE, size: [1.5, 3], speed: [2, 6], lifeSeconds: [0.15, 0.3], gravityShare: 0, dragPerSecond: 3, growth: 2 },
  ],
  airframeKill: [
    { count: 14, glows: true, colors: FIRE, size: [2, 4.5], speed: [4, 14], lifeSeconds: [0.35, 0.7], gravityShare: -0.1, dragPerSecond: 2.5, growth: 1.8 },
    { count: 14, glows: false, colors: SMOKE, size: [2.5, 5], speed: [3, 10], lifeSeconds: [1.6, 3], gravityShare: -0.12, dragPerSecond: 1.8, growth: 2.4 },
    { count: 16, glows: false, colors: [0xd95f1e, 0x2f3338, 0x8b9299], size: [0.4, 1.1], speed: [18, 45], lifeSeconds: [1.8, 3.2], gravityShare: 1, dragPerSecond: 0.4, growth: 0.6 },
  ],
  cannonHit: [
    { count: 5, glows: true, colors: FIRE, size: [0.35, 0.8], speed: [8, 22], lifeSeconds: [0.12, 0.3], gravityShare: 0.5, dragPerSecond: 1, growth: 0.2 },
  ],
  splash: [
    { count: 7, glows: false, colors: SPRAY, size: [0.6, 1.5], speed: [5, 13], lifeSeconds: [0.5, 0.9], gravityShare: 1, dragPerSecond: 0.8, growth: 0.3, upwardOnly: true },
  ],
  crash: [
    { count: 22, glows: true, colors: FIRE, size: [3, 7], speed: [6, 22], lifeSeconds: [0.5, 1], gravityShare: -0.1, dragPerSecond: 2.2, growth: 2 },
    { count: 20, glows: false, colors: SMOKE, size: [4, 8], speed: [4, 14], lifeSeconds: [2.2, 4], gravityShare: -0.15, dragPerSecond: 1.6, growth: 2.6 },
    { count: 24, glows: false, colors: [0x2a66c8, 0x2f3338, 0x8b9299], size: [0.5, 1.4], speed: [20, 55], lifeSeconds: [2, 3.5], gravityShare: 1, dragPerSecond: 0.3, growth: 0.6 },
  ],
} satisfies Record<string, readonly ChunkRecipe[]>;

export type BurstName = keyof typeof BURSTS;

/** Enough for a kill, a crash and a stream of cannon strikes at once; older chunks are overwritten beyond it. */
const CHUNKS_PER_KIND = 220;
const TUMBLE_RADIANS_PER_SECOND = 5;
/** A chunk closes to nothing over this last share of its life, so it never just blinks out. */
const CLOSING_SHARE_OF_LIFE = 0.2;

interface Chunk {
  readonly position: THREE.Vector3;
  readonly velocity: THREE.Vector3;
  readonly tumbleAxis: THREE.Vector3;
  ageSeconds: number;
  lifeSeconds: number;
  size: number;
  growth: number;
  gravityShare: number;
  dragPerSecond: number;
}

/** A dead chunk is drawn at zero size rather than removed. */
class ChunkCloud {
  public readonly mesh: THREE.InstancedMesh;
  private readonly chunks: Chunk[];
  private nextSlot = 0;
  private liveCount = 0;
  private readonly matrix = new THREE.Matrix4();
  private readonly turn = new THREE.Quaternion();
  private readonly scale = new THREE.Vector3();
  private readonly skyward = new THREE.Vector3();
  private readonly color = new THREE.Color();

  constructor(geometry: THREE.BufferGeometry, material: THREE.Material) {
    this.mesh = new THREE.InstancedMesh(geometry, material, CHUNKS_PER_KIND);
    // chunks are scattered across the world, far from the mesh's own origin
    this.mesh.frustumCulled = false;
    this.chunks = Array.from({ length: CHUNKS_PER_KIND }, () => ({
      position: new THREE.Vector3(),
      velocity: new THREE.Vector3(),
      tumbleAxis: new THREE.Vector3(1, 0, 0),
      ageSeconds: 0,
      lifeSeconds: 0,
      size: 0,
      growth: 1,
      gravityShare: 0,
      dragPerSecond: 0,
    }));
    this.matrix.makeScale(0, 0, 0);
    this.chunks.forEach((_chunk, index) => {
      this.mesh.setMatrixAt(index, this.matrix);
      this.mesh.setColorAt(index, this.color.set(0xffffff));
    });
  }

  public throwChunks(at: THREE.Vector3, carried: THREE.Vector3, recipe: ChunkRecipe): void {
    for (let i = 0; i < recipe.count; i += 1) {
      const slot = this.nextSlot;
      this.nextSlot = (this.nextSlot + 1) % CHUNKS_PER_KIND;
      const chunk = this.chunks[slot];

      chunk.position.copy(at);
      chunk.velocity.randomDirection();
      if (recipe.upwardOnly) {
        const skyward = skywardAt(at, this.skyward);
        const outward = chunk.velocity.dot(skyward);
        chunk.velocity.addScaledVector(skyward, Math.abs(outward) - outward + 1).normalize();
      }
      chunk.tumbleAxis.randomDirection();
      chunk.velocity.multiplyScalar(pick(recipe.speed)).add(carried);
      chunk.ageSeconds = 0;
      chunk.lifeSeconds = pick(recipe.lifeSeconds);
      chunk.size = pick(recipe.size);
      chunk.growth = recipe.growth;
      chunk.gravityShare = recipe.gravityShare;
      chunk.dragPerSecond = recipe.dragPerSecond;

      const paint = recipe.colors[Math.floor(Math.random() * recipe.colors.length)];
      this.mesh.setColorAt(slot, this.color.set(paint));
    }
    this.liveCount = CHUNKS_PER_KIND;
    if (this.mesh.instanceColor) {
      this.mesh.instanceColor.needsUpdate = true;
    }
  }

  public update(deltaSeconds: number): void {
    if (this.liveCount === 0) {
      return;
    }
    let live = 0;
    this.chunks.forEach((chunk, index) => {
      if (chunk.ageSeconds >= chunk.lifeSeconds) {
        return;
      }
      chunk.ageSeconds += deltaSeconds;
      const spent = Math.min(1, chunk.ageSeconds / chunk.lifeSeconds);
      if (spent >= 1) {
        this.matrix.makeScale(0, 0, 0);
        this.mesh.setMatrixAt(index, this.matrix);
        return;
      }
      live += 1;
      chunk.velocity.addScaledVector(
        skywardAt(chunk.position, this.skyward),
        -EARTH_GRAVITY_MPS2 * chunk.gravityShare * deltaSeconds
      );
      chunk.velocity.multiplyScalar(Math.max(0, 1 - chunk.dragPerSecond * deltaSeconds));
      chunk.position.addScaledVector(chunk.velocity, deltaSeconds);

      const closing = Math.min(1, (1 - spent) / CLOSING_SHARE_OF_LIFE);
      const size = chunk.size * THREE.MathUtils.lerp(1, chunk.growth, spent) * closing;
      this.turn.setFromAxisAngle(chunk.tumbleAxis, chunk.ageSeconds * TUMBLE_RADIANS_PER_SECOND);
      this.matrix.compose(chunk.position, this.turn, this.scale.setScalar(size));
      this.mesh.setMatrixAt(index, this.matrix);
    });
    this.liveCount = live;
    this.mesh.instanceMatrix.needsUpdate = true;
  }
}

function pick([low, high]: readonly [number, number]): number {
  return low + (high - low) * Math.random();
}

export default class Explosions extends GameObject {
  private lit?: ChunkCloud;
  private glowing?: ChunkCloud;
  private readonly still = new THREE.Vector3();

  public init(): void {
    // unit across, so a chunk's size is its scale
    const chunkShape = this.trackGeometry(new THREE.IcosahedronGeometry(0.5, 0));
    this.lit = new ChunkCloud(
      chunkShape,
      this.track(new THREE.MeshLambertMaterial({ flatShading: true }))
    );
    this.glowing = new ChunkCloud(chunkShape, this.track(new THREE.MeshBasicMaterial()));
    this.lit.mesh.castShadow = false;
    this.object3d.add(this.lit.mesh, this.glowing.mesh);
  }

  /** `carried` is the velocity of whatever blew up: its wreckage keeps going that way. */
  public burst(name: BurstName, at: THREE.Vector3, carried: THREE.Vector3 = this.still): void {
    const recipes: readonly ChunkRecipe[] = BURSTS[name];
    recipes.forEach((recipe) =>
      (recipe.glows ? this.glowing : this.lit)?.throwChunks(at, carried, recipe)
    );
  }

  public update(deltaSeconds: number): void {
    this.lit?.update(deltaSeconds);
    this.glowing?.update(deltaSeconds);
  }

  public dispose(): void {
    // an InstancedMesh owns its per-copy buffers, outside the tracking helpers
    this.lit?.mesh.dispose();
    this.glowing?.mesh.dispose();
    super.dispose();
  }
}
