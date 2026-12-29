import * as THREE from "three";

export type Triple = readonly [number, number, number];
export type Shape = () => THREE.BufferGeometry;

/**
 * Every model in this folder is a table of these. Lengths are metres, the
 * origin sits on the floor under the model, +y is up and +z is its front.
 */
export interface Part {
  shape: Shape;
  /** Centre of the part. */
  at: Triple;
  colour: number;
  /** Euler XYZ. A prism or cone stands along y until tilted. */
  tiltDegrees?: Triple;
  /** Scale along the part's own axes, applied before the tilt. */
  stretch?: Triple;
  /** Placed a second time, reflected across the model's x = 0 plane. */
  mirrored?: boolean;
  /**
   * `solid` parts are what a collider is measured from, `glow` parts ignore the
   * lights, and the rest is `trim`: seen, never hit.
   */
  role?: PartRole;
}

export type PartRole = "solid" | "trim" | "glow";

export const box =
  (width: number, height: number, depth: number): Shape =>
  () =>
    new THREE.BoxGeometry(width, height, depth);

export const prism =
  (sides: number, radius: number, height: number, topRadius = radius): Shape =>
  () =>
    new THREE.CylinderGeometry(topRadius, radius, height, sides);

export const cone = (sides: number, radius: number, height: number): Shape =>
  prism(sides, radius, height, 0);

/** Twenty faces; each subdivision quadruples them. */
export const ball =
  (radius: number, subdivisions = 0): Shape =>
  () =>
    new THREE.IcosahedronGeometry(radius, subdivisions);

export const boulder =
  (radius: number): Shape =>
  () =>
    new THREE.DodecahedronGeometry(radius);

export const gem =
  (radius: number): Shape =>
  () =>
    new THREE.OctahedronGeometry(radius);

export function roleOf(part: Part): PartRole {
  return part.role ?? "trim";
}

/**
 * One vertex-coloured geometry out of many parts, so a whole model costs one
 * draw call and can be instanced. Triangles are left unshared so each face
 * keeps its own normal - that is the faceted look.
 */
export function mergeParts(parts: readonly Part[]): THREE.BufferGeometry {
  const positions: number[] = [];
  const colours: number[] = [];
  parts.flatMap(withMirrorImage).forEach((part) => appendPart(part, positions, colours));

  const merged = new THREE.BufferGeometry();
  merged.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  merged.setAttribute("color", new THREE.Float32BufferAttribute(colours, 3));
  merged.computeVertexNormals();
  return merged;
}

/**
 * The shapes are all symmetric, so the mirror image is the same shape placed
 * and tilted the other way. Reflecting the geometry itself would flip its
 * winding and turn it inside out.
 */
function withMirrorImage(part: Part): Part[] {
  if (!part.mirrored) {
    return [part];
  }
  const [x, y, z] = part.at;
  const [tiltX, tiltY, tiltZ] = part.tiltDegrees ?? [0, 0, 0];
  return [part, { ...part, at: [-x, y, z], tiltDegrees: [tiltX, -tiltY, -tiltZ] }];
}

function appendPart(part: Part, positions: number[], colours: number[]): void {
  const primitive = part.shape();
  const triangles = primitive.index ? primitive.toNonIndexed() : primitive;
  triangles.applyMatrix4(placementOf(part));

  const colour = new THREE.Color(part.colour);
  const vertices = triangles.getAttribute("position");
  for (let vertex = 0; vertex < vertices.count; vertex += 1) {
    positions.push(vertices.getX(vertex), vertices.getY(vertex), vertices.getZ(vertex));
    colours.push(colour.r, colour.g, colour.b);
  }

  primitive.dispose();
  triangles.dispose();
}

function placementOf(part: Part): THREE.Matrix4 {
  const [tiltX, tiltY, tiltZ] = (part.tiltDegrees ?? [0, 0, 0]).map(THREE.MathUtils.degToRad);
  return new THREE.Matrix4().compose(
    new THREE.Vector3(...part.at),
    new THREE.Quaternion().setFromEuler(new THREE.Euler(tiltX, tiltY, tiltZ)),
    new THREE.Vector3(...(part.stretch ?? [1, 1, 1]))
  );
}
