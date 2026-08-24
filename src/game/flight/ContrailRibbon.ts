import * as THREE from "three";

/**
 * How long a wisp survives, and the limit that binds at every speed: the buffer
 * below is sized to outlast it, so the trail is the same length whatever the
 * frame rate. Sizing the buffer short instead would tie the trail to a fixed
 * number of frames, which stretches on a slow machine and shrinks on a fast one.
 */
const TRAIL_SECONDS = 0.6;
/** Minimum step between samples; past `this x fps` metres per second - 180 m/s at 60 fps - a frame covers more and sets the step itself. */
const SAMPLE_SPACING_METRES = 3;
/** Holds TRAIL_SECONDS of samples up to about 200 fps, where one is laid per frame. */
const MAX_SAMPLES = 120;
const CORE_HALF_WIDTH_METRES = 0.25;
/** The core loses coherence as it ages, so the ribbon widens and thins. */
const SPREAD_METRES_PER_SECOND = 1.1;

/** Soft edge, dense middle: an outer vertex either side of an opaque centre. */
const VERTICES_PER_SAMPLE = 3;
const INDICES_PER_SEGMENT = 12;
const DEGENERATE_LENGTH_SQ = 1e-8;

interface Sample {
  readonly position: THREE.Vector3;
  ageSeconds: number;
  strength: number;
}

/**
 * One vapour trail: a ribbon of world-space samples that ages out. Buffers are
 * allocated once and rewritten in place, and the ribbon is turned to face the
 * camera every frame so it never thins to an invisible edge in a roll.
 */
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
    if (newest && position.distanceToSquared(newest.position) < SAMPLE_SPACING_METRES ** 2) {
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
      this.edge.multiplyScalar(CORE_HALF_WIDTH_METRES + sample.ageSeconds * SPREAD_METRES_PER_SECOND);

      // two fades multiply: age dissolves the wisp over TRAIL_SECONDS, and the
      // taper toward the oldest sample stops its far end on a point rather than
      // a hard edge. Together they fall off on a curve, not linearly with age.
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
    centre: THREE.Vector3,
    side: number,
    alpha: number
  ): void {
    const p = vertex * 3;
    this.positions[p] = centre.x + this.edge.x * side;
    this.positions[p + 1] = centre.y + this.edge.y * side;
    this.positions[p + 2] = centre.z + this.edge.z * side;

    const c = vertex * 4;
    this.colors[c] = 1;
    this.colors[c + 1] = 1;
    this.colors[c + 2] = 1;
    this.colors[c + 3] = alpha;
  }

  /** Oldest-first index into the ring. */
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

/** Two quads per segment: outer edge to centre on each side. */
function buildRibbonIndices(): Uint16Array {
  const indices = new Uint16Array((MAX_SAMPLES - 1) * INDICES_PER_SEGMENT);
  for (let segment = 0; segment < MAX_SAMPLES - 1; segment += 1) {
    const [left, centre, right] = [0, 1, 2].map((offset) => segment * VERTICES_PER_SAMPLE + offset);
    const [nextLeft, nextCentre, nextRight] = [left, centre, right].map(
      (vertex) => vertex + VERTICES_PER_SAMPLE
    );
    indices.set(
      [
        left, centre, nextCentre,
        left, nextCentre, nextLeft,
        centre, right, nextRight,
        centre, nextRight, nextCentre,
      ],
      segment * INDICES_PER_SEGMENT
    );
  }
  return indices;
}
