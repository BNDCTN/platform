import * as THREE from "three";

/** MAX_SAMPLES is sized to outlast this, or the trail's length would depend on the frame rate. */
const TRAIL_SECONDS = 0.6;
/** A minimum: at speed one frame covers more and sets the step itself. */
const SAMPLE_SPACING_METERS = 3;
/** Holds TRAIL_SECONDS of samples up to about 200 fps, where one is laid per frame. */
const MAX_SAMPLES = 120;
const CORE_HALF_WIDTH_METERS = 0.25;
const SPREAD_METERS_PER_SECOND = 1.1;

/** An outer vertex either side of an opaque center. */
const VERTICES_PER_SAMPLE = 3;
const INDICES_PER_SEGMENT = 12;
const DEGENERATE_LENGTH_SQ = 1e-8;

interface Sample {
  readonly position: THREE.Vector3;
  ageSeconds: number;
  strength: number;
}

export default class ContrailRibbon {
  public readonly geometry = new THREE.BufferGeometry();
  public readonly material = new THREE.MeshBasicMaterial({
    vertexColors: true,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  public readonly mesh: THREE.Mesh;

  private readonly samples: Sample[] = Array.from({ length: MAX_SAMPLES }, () => ({
    position: new THREE.Vector3(),
    ageSeconds: 0,
    strength: 0,
  }));
  private readonly positions = new Float32Array(MAX_SAMPLES * VERTICES_PER_SAMPLE * 3);
  private readonly colors = new Float32Array(MAX_SAMPLES * VERTICES_PER_SAMPLE * 4);
  private readonly tangent = new THREE.Vector3();
  private readonly toCamera = new THREE.Vector3();
  private readonly edge = new THREE.Vector3();
  private oldest = 0;
  private live = 0;

  constructor() {
    this.geometry.setAttribute("position", new THREE.BufferAttribute(this.positions, 3));
    this.geometry.setAttribute("color", new THREE.BufferAttribute(this.colors, 4));
    this.geometry.setIndex(new THREE.BufferAttribute(buildRibbonIndices(), 1));
    this.geometry.setDrawRange(0, 0);

    this.mesh = new THREE.Mesh(this.geometry, this.material);
    // the ribbon lives in world space and its bounds change every frame
    this.mesh.frustumCulled = false;
  }

  public emit(position: THREE.Vector3, strength: number): void {
    const newest = this.live > 0 ? this.sampleAt(this.live - 1) : undefined;
    if (newest && position.distanceToSquared(newest.position) < SAMPLE_SPACING_METERS ** 2) {
      return;
    }
    const sample = this.claimSlot();
    sample.position.copy(position);
    sample.ageSeconds = 0;
    sample.strength = strength;
  }

  public update(deltaSeconds: number, cameraPosition: THREE.Vector3): void {
    this.age(deltaSeconds);
    this.writeVertices(cameraPosition);
  }

  public clear(): void {
    this.live = 0;
    this.oldest = 0;
    this.geometry.setDrawRange(0, 0);
  }

  public dispose(): void {
    this.geometry.dispose();
    this.material.dispose();
  }

  private age(deltaSeconds: number): void {
    for (let i = 0; i < this.live; i += 1) {
      this.sampleAt(i).ageSeconds += deltaSeconds;
    }
    // the oldest samples sit at the front, so expiry only ever trims the head
    while (this.live > 0 && this.sampleAt(0).ageSeconds > TRAIL_SECONDS) {
      this.oldest = (this.oldest + 1) % MAX_SAMPLES;
      this.live -= 1;
    }
  }

  private writeVertices(cameraPosition: THREE.Vector3): void {
    const lastIndex = Math.max(1, this.live - 1);
    for (let i = 0; i < this.live; i += 1) {
      const sample = this.sampleAt(i);
      this.faceCamera(i, cameraPosition);
      this.edge.multiplyScalar(CORE_HALF_WIDTH_METERS + sample.ageSeconds * SPREAD_METERS_PER_SECOND);

      // age dissolves the wisp; the taper toward the oldest sample ends it on a point, not a hard edge
      const dissipated = 1 - sample.ageSeconds / TRAIL_SECONDS;
      const alpha = sample.strength * dissipated * (i / lastIndex);

      const vertex = i * VERTICES_PER_SAMPLE;
      this.writeVertex(vertex, sample.position, -1, 0);
      this.writeVertex(vertex + 1, sample.position, 0, alpha);
      this.writeVertex(vertex + 2, sample.position, 1, 0);
    }

    this.geometry.setDrawRange(0, Math.max(0, this.live - 1) * INDICES_PER_SEGMENT);
    this.geometry.attributes.position.needsUpdate = true;
    this.geometry.attributes.color.needsUpdate = true;
  }

  /** Leaves `edge` as the unit axis across the trail that is broadest from the camera. */
  private faceCamera(index: number, cameraPosition: THREE.Vector3): void {
    const ahead = this.sampleAt(Math.min(index + 1, this.live - 1)).position;
    const behind = this.sampleAt(Math.max(index - 1, 0)).position;
    this.tangent.subVectors(ahead, behind);
    this.toCamera.subVectors(cameraPosition, this.sampleAt(index).position);

    this.edge.crossVectors(this.tangent, this.toCamera);
    if (this.edge.lengthSq() < DEGENERATE_LENGTH_SQ) {
      // looking straight down the trail: any perpendicular will do
      this.edge.set(0, 1, 0).cross(this.tangent);
      if (this.edge.lengthSq() < DEGENERATE_LENGTH_SQ) {
        this.edge.set(1, 0, 0).cross(this.tangent);
      }
    }
    this.edge.normalize();
  }

  private writeVertex(
    vertex: number,
    center: THREE.Vector3,
    side: number,
    alpha: number
  ): void {
    const p = vertex * 3;
    this.positions[p] = center.x + this.edge.x * side;
    this.positions[p + 1] = center.y + this.edge.y * side;
    this.positions[p + 2] = center.z + this.edge.z * side;

    const c = vertex * 4;
    this.colors[c] = 1;
    this.colors[c + 1] = 1;
    this.colors[c + 2] = 1;
    this.colors[c + 3] = alpha;
  }

  private sampleAt(index: number): Sample {
    return this.samples[(this.oldest + index) % MAX_SAMPLES];
  }

  private claimSlot(): Sample {
    const slot = (this.oldest + this.live) % MAX_SAMPLES;
    if (this.live === MAX_SAMPLES) {
      this.oldest = (this.oldest + 1) % MAX_SAMPLES;
    } else {
      this.live += 1;
    }
    return this.samples[slot];
  }
}

function buildRibbonIndices(): Uint16Array {
  const indices = new Uint16Array((MAX_SAMPLES - 1) * INDICES_PER_SEGMENT);
  for (let segment = 0; segment < MAX_SAMPLES - 1; segment += 1) {
    const [left, center, right] = [0, 1, 2].map((offset) => segment * VERTICES_PER_SAMPLE + offset);
    const [nextLeft, nextCenter, nextRight] = [left, center, right].map(
      (vertex) => vertex + VERTICES_PER_SAMPLE
    );
    indices.set(
      [
        left, center, nextCenter,
        left, nextCenter, nextLeft,
        center, right, nextRight,
        center, nextRight, nextCenter,
      ],
      segment * INDICES_PER_SEGMENT
    );
  }
  return indices;
}
