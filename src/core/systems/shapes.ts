import * as THREE from "three";
import Ammo from "ammo.js";

// Bullet's own default, correct now that one unit is one meter
const DEFAULT_MARGIN = 0.04;
/** Cap on points fed into a convex hull so dense models stay cheap to build. */
const MAX_HULL_POINTS = 1024;
const UNTURNED = new THREE.Quaternion();

export interface BuiltShape {
  shape: Ammo.btCollisionShape;
  /** Compound children - Bullet does not free these with the parent shape. */
  children: Ammo.btCollisionShape[];
}

/** Box matching the bounds of `boundsSource`, recentered on the root's origin. */
export function buildBoxShape(root: THREE.Object3D, boundsSource: THREE.Object3D): BuiltShape {
  root.updateMatrixWorld(true);
  const bounds = new THREE.Box3().setFromObject(boundsSource);
  const box = boxShapeFromBounds(bounds);

  const offset = bounds
    .getCenter(new THREE.Vector3())
    .sub(root.getWorldPosition(new THREE.Vector3()));
  if (offset.lengthSq() < 1e-6) {
    return { shape: box, children: [] };
  }
  const compound = new Ammo.btCompoundShape();
  addCompoundChild(compound, box, offset);
  return { shape: compound, children: [box] };
}

export function buildSphereShape(radiusMeters: number): BuiltShape {
  return { shape: new Ammo.btSphereShape(radiusMeters), children: [] };
}

/**
 * One compound shape from several box parts (e.g. a ship hull plus its island
 * tiers). Each box lies along its source's own axes, so a part turned within
 * the root is not padded out to the world-aligned box around it.
 */
export function buildCompoundBoxShape(
  root: THREE.Object3D,
  boundsSources: THREE.Object3D[]
): BuiltShape {
  root.updateMatrixWorld(true);
  const rootPosition = root.getWorldPosition(new THREE.Vector3());
  const compound = new Ammo.btCompoundShape();

  const children = boundsSources.map((source) => {
    const { bounds, turn } = measureAlongOwnAxes(source);
    const box = boxShapeFromBounds(bounds);
    const center = bounds.getCenter(new THREE.Vector3()).applyQuaternion(turn).sub(rootPosition);
    addCompoundChild(compound, box, center, turn);
    return box;
  });
  return { shape: compound, children };
}

interface OrientedBounds {
  /** Extents of the source's meshes, in meters, in a frame turned like the source. */
  bounds: THREE.Box3;
  /** That frame's rotation in the world. */
  turn: THREE.Quaternion;
}

/**
 * Measured from the vertices rather than by scaling a local bounding box: the
 * world matrix carries any scale or mirroring there is, and whatever `turn`
 * decomposes to, the box still holds every vertex - at worst loosely.
 */
function measureAlongOwnAxes(source: THREE.Object3D): OrientedBounds {
  const turn = source.getWorldQuaternion(new THREE.Quaternion());
  const worldToOwnAxes = new THREE.Matrix4().makeRotationFromQuaternion(turn.clone().invert());
  const meshToOwnAxes = new THREE.Matrix4();
  const vertex = new THREE.Vector3();
  const bounds = new THREE.Box3();

  for (const mesh of collectBufferMeshes(source)) {
    meshToOwnAxes.multiplyMatrices(worldToOwnAxes, mesh.matrixWorld);
    const position = positionOf(mesh);
    for (let i = 0; i < position.count; i++) {
      bounds.expandByPoint(vertex.fromBufferAttribute(position, i).applyMatrix4(meshToOwnAxes));
    }
  }
  return { bounds, turn };
}

/** Single convex hull over every mesh under `root`, in root-local space. */
export function buildConvexHullShape(root: THREE.Object3D): BuiltShape {
  root.updateMatrixWorld(true);
  const points = collectHullPoints(root);

  const hull = new Ammo.btConvexHullShape();
  const scratch = new Ammo.btVector3(0, 0, 0);
  points.forEach((point, index) => {
    scratch.setValue(point.x, point.y, point.z);
    // Bullet recomputes the local AABB only when asked; do it on the last point
    hull.addPoint(scratch, index === points.length - 1);
  });
  Ammo.destroy(scratch);
  hull.setMargin(DEFAULT_MARGIN);

  return { shape: hull, children: [] };
}

function collectHullPoints(root: THREE.Object3D): THREE.Vector3[] {
  const meshes = collectBufferMeshes(root);
  const totalVertices = meshes.reduce((sum, mesh) => sum + positionOf(mesh).count, 0);
  const stride = Math.max(1, Math.ceil(totalVertices / MAX_HULL_POINTS));

  const rootInverse = new THREE.Matrix4().copy(root.matrixWorld).invert();
  const toRoot = new THREE.Matrix4();
  const points: THREE.Vector3[] = [];

  for (const mesh of meshes) {
    toRoot.multiplyMatrices(rootInverse, mesh.matrixWorld);
    const position = positionOf(mesh);
    for (let i = 0; i < position.count; i += stride) {
      points.push(new THREE.Vector3().fromBufferAttribute(position, i).applyMatrix4(toRoot));
    }
    // strided sampling can skip extreme vertices; the bounds corners guarantee the
    // hull reaches the mesh's true extents (belly, wingtips, nose). Bounds go into
    // a local Box3 because computeBoundingBox() would mutate geometry that
    // AssetSystem caches and shares between entities.
    const bounds = new THREE.Box3().setFromBufferAttribute(position);
    for (const corner of boundsCorners(bounds)) {
      points.push(corner.applyMatrix4(toRoot));
    }
  }
  return points;
}

function boxShapeFromBounds(bounds: THREE.Box3): Ammo.btBoxShape {
  const size = bounds.getSize(new THREE.Vector3());
  const halfExtents = new Ammo.btVector3(size.x / 2, size.y / 2, size.z / 2);
  const box = new Ammo.btBoxShape(halfExtents);
  Ammo.destroy(halfExtents);
  box.setMargin(DEFAULT_MARGIN);
  return box;
}

function addCompoundChild(
  compound: Ammo.btCompoundShape,
  shape: Ammo.btCollisionShape,
  offset: THREE.Vector3,
  turn: THREE.Quaternion = UNTURNED
): void {
  const origin = new Ammo.btVector3(offset.x, offset.y, offset.z);
  const rotation = new Ammo.btQuaternion(turn.x, turn.y, turn.z, turn.w);
  const localTransform = new Ammo.btTransform();
  localTransform.setIdentity();
  localTransform.setOrigin(origin);
  localTransform.setRotation(rotation);
  compound.addChildShape(localTransform, shape);
  Ammo.destroy(origin);
  Ammo.destroy(rotation);
  Ammo.destroy(localTransform);
}

function collectBufferMeshes(root: THREE.Object3D): THREE.Mesh[] {
  const meshes: THREE.Mesh[] = [];
  root.traverse((child) => {
    const mesh = child as THREE.Mesh;
    if (mesh.isMesh) {
      meshes.push(mesh);
    }
  });
  return meshes;
}

function positionOf(mesh: THREE.Mesh): THREE.BufferAttribute {
  return mesh.geometry.getAttribute("position") as THREE.BufferAttribute;
}

function boundsCorners(bounds: THREE.Box3): THREE.Vector3[] {
  return Array.from({ length: 8 }, (_unused, corner) =>
    new THREE.Vector3(
      corner & 1 ? bounds.max.x : bounds.min.x,
      corner & 2 ? bounds.max.y : bounds.min.y,
      corner & 4 ? bounds.max.z : bounds.min.z
    )
  );
}
