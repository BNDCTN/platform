import * as THREE from "three";

/**
 * A convex volume: the points on the positive side of every plane. Planes and
 * `frame` are stated in the same space - the one `toRegionSpace` maps the
 * source geometry into.
 */
export interface CutRegion {
  planes: readonly THREE.Plane[];
  /** Only triangles painted with these materials are cut; the rest pass through untouched. */
  materialIndices: readonly number[];
  /** The piece's geometry is written relative to this frame, so it can hang off a pivot placed there. */
  frame: THREE.Matrix4;
}

export interface CutResult {
  /** What is left of the source, in the source's own vertex space and material groups. */
  remainder: THREE.BufferGeometry;
  /** One geometry per region, in that region's frame. */
  pieces: THREE.BufferGeometry[];
}

interface Corner {
  position: THREE.Vector3;
  regionPosition: THREE.Vector3;
  normal: THREE.Vector3;
  uv: THREE.Vector2;
}

type Polygon = Corner[];

/** Closer than this to a plane counts as lying on it, so a cut along an existing edge splits nothing. */
const ON_PLANE_METERS = 1e-4;
const VERTICES_PER_TRIANGLE = 3;

/** Triangles that straddle a region's boundary are split along it, so the cut is exact. */
export function cutRegionsOut(
  source: THREE.BufferGeometry,
  toRegionSpace: THREE.Matrix4,
  regions: readonly CutRegion[]
): CutResult {
  const triangles = source.index ? source.toNonIndexed() : source;
  const remainder = new GroupedTriangles();
  const pieces = regions.map(() => new GroupedTriangles());

  materialRuns(triangles).forEach(({ start, count, materialIndex }) => {
    const cutters = regions
      .map((region, index) => ({ region, index }))
      .filter(({ region }) => region.materialIndices.includes(materialIndex));

    for (let first = start; first < start + count; first += VERTICES_PER_TRIANGLE) {
      let uncut: Polygon[] = [readTriangle(triangles, first, toRegionSpace)];
      for (const { region, index } of cutters) {
        const stillUncut: Polygon[] = [];
        for (const polygon of uncut) {
          const { inside, outside } = clipToRegion(polygon, region.planes);
          if (inside) {
            pieces[index].add(inside, materialIndex);
          }
          stillUncut.push(...outside);
        }
        uncut = stillUncut;
      }
      uncut.forEach((polygon) => remainder.add(polygon, materialIndex));
    }
  });

  if (triangles !== source) {
    triangles.dispose();
  }
  const normalToRegionSpace = new THREE.Matrix3().getNormalMatrix(toRegionSpace);
  return {
    remainder: remainder.build((corner) => corner.position, (corner) => corner.normal),
    pieces: pieces.map((piece, index) => {
      const toFrame = regions[index].frame.clone().invert();
      const normalToFrame = new THREE.Matrix3()
        .getNormalMatrix(toFrame)
        .multiply(normalToRegionSpace);
      return piece.build(
        (corner) => corner.regionPosition.clone().applyMatrix4(toFrame),
        (corner) => corner.normal.clone().applyMatrix3(normalToFrame).normalize()
      );
    }),
  };
}

interface MaterialRun {
  start: number;
  count: number;
  materialIndex: number;
}

function materialRuns(geometry: THREE.BufferGeometry): MaterialRun[] {
  if (geometry.groups.length > 0) {
    return geometry.groups.map(({ start, count, materialIndex = 0 }) => ({
      start,
      count,
      materialIndex,
    }));
  }
  return [{ start: 0, count: geometry.getAttribute("position").count, materialIndex: 0 }];
}

function readTriangle(
  geometry: THREE.BufferGeometry,
  firstVertex: number,
  toRegionSpace: THREE.Matrix4
): Polygon {
  const positions = geometry.getAttribute("position") as THREE.BufferAttribute;
  const normals = geometry.getAttribute("normal") as THREE.BufferAttribute;
  const uvs = geometry.getAttribute("uv") as THREE.BufferAttribute | undefined;
  return [0, 1, 2].map((corner) => {
    const vertex = firstVertex + corner;
    const position = new THREE.Vector3().fromBufferAttribute(positions, vertex);
    return {
      position,
      regionPosition: position.clone().applyMatrix4(toRegionSpace),
      normal: new THREE.Vector3().fromBufferAttribute(normals, vertex),
      uv: uvs ? new THREE.Vector2().fromBufferAttribute(uvs, vertex) : new THREE.Vector2(),
    };
  });
}

function clipToRegion(
  polygon: Polygon,
  planes: readonly THREE.Plane[]
): { inside?: Polygon; outside: Polygon[] } {
  const outside: Polygon[] = [];
  let inside = polygon;
  for (const plane of planes) {
    const { front, back } = splitByPlane(inside, plane);
    if (back.length >= VERTICES_PER_TRIANGLE) {
      outside.push(back);
    }
    if (front.length < VERTICES_PER_TRIANGLE) {
      return { outside };
    }
    inside = front;
  }
  return { inside, outside };
}

function splitByPlane(polygon: Polygon, plane: THREE.Plane): { front: Polygon; back: Polygon } {
  const distances = polygon.map((corner) => {
    const distance = plane.distanceToPoint(corner.regionPosition);
    return Math.abs(distance) < ON_PLANE_METERS ? 0 : distance;
  });
  if (distances.every((distance) => distance <= 0)) {
    return { front: [], back: polygon };
  }
  if (distances.every((distance) => distance >= 0)) {
    return { front: polygon, back: [] };
  }

  const front: Polygon = [];
  const back: Polygon = [];
  polygon.forEach((corner, index) => {
    const next = (index + 1) % polygon.length;
    const here = distances[index];
    const there = distances[next];
    if (here >= 0) {
      front.push(corner);
    }
    if (here <= 0) {
      back.push(corner);
    }
    if (here * there < 0) {
      const crossing = cornerBetween(corner, polygon[next], here / (here - there));
      front.push(crossing);
      back.push(crossing);
    }
  });
  return { front, back };
}

function cornerBetween(from: Corner, to: Corner, fraction: number): Corner {
  return {
    position: from.position.clone().lerp(to.position, fraction),
    regionPosition: from.regionPosition.clone().lerp(to.regionPosition, fraction),
    normal: from.normal.clone().lerp(to.normal, fraction).normalize(),
    uv: from.uv.clone().lerp(to.uv, fraction),
  };
}

class GroupedTriangles {
  private readonly cornersByMaterial = new Map<number, Corner[]>();

  public add(polygon: Polygon, materialIndex: number): void {
    let corners = this.cornersByMaterial.get(materialIndex);
    if (!corners) {
      corners = [];
      this.cornersByMaterial.set(materialIndex, corners);
    }
    // a convex polygon fans out from its first corner
    for (let corner = 1; corner < polygon.length - 1; corner += 1) {
      corners.push(polygon[0], polygon[corner], polygon[corner + 1]);
    }
  }

  public build(
    positionOf: (corner: Corner) => THREE.Vector3,
    normalOf: (corner: Corner) => THREE.Vector3
  ): THREE.BufferGeometry {
    const total = [...this.cornersByMaterial.values()].reduce(
      (sum, corners) => sum + corners.length,
      0
    );
    const positions = new Float32Array(total * 3);
    const normals = new Float32Array(total * 3);
    const uvs = new Float32Array(total * 2);
    const geometry = new THREE.BufferGeometry();

    let vertex = 0;
    [...this.cornersByMaterial.keys()]
      .sort((left, right) => left - right)
      .forEach((materialIndex) => {
        const corners = this.cornersByMaterial.get(materialIndex) ?? [];
        geometry.addGroup(vertex, corners.length, materialIndex);
        corners.forEach((corner) => {
          positionOf(corner).toArray(positions, vertex * 3);
          normalOf(corner).toArray(normals, vertex * 3);
          corner.uv.toArray(uvs, vertex * 2);
          vertex += 1;
        });
      });

    geometry.setAttribute("position", new THREE.BufferAttribute(positions, 3));
    geometry.setAttribute("normal", new THREE.BufferAttribute(normals, 3));
    geometry.setAttribute("uv", new THREE.BufferAttribute(uvs, 2));
    return geometry;
  }
}
