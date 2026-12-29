import * as THREE from "three";
import Ammo from "ammo.js";

// Bullet's own default, correct now that one unit is one metre
const DEFAULT_MARGIN = 0.04;
/** Cap on points fed into a convex hull so dense models stay cheap to build. */
const MAX_HULL_POINTS = 1024;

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

/** One compound shape from several box parts (e.g. a ship hull plus its island tiers). */
export function buildCompoundBoxShape(
  root: THREE.Object3D,
  boundsSources: THREE.Object3D[]
): BuiltShape {
  root.updateMatrixWorld(true);
  const rootPosition = root.getWorldPosition(new THREE.Vector3());
  const compound = new Ammo.btCompoundShape();
  const children: Ammo.btCollisionShape[] = [];

  for (const source of boundsSources) {
    const bounds = new THREE.Box3().setFromObject(source);
    const box = boxShapeFromBounds(bounds);
    addCompoundChild(compound, box, bounds.getCenter(new THREE.Vector3()).sub(rootPosition));
    children.push(box);
  }
  return { shape: compound, children };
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

  const rootInverse = new THREE.Matrix4().getInverse(root.matrixWorld);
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
  offset: THREE.Vector3
): void {
  const origin = new Ammo.btVector3(offset.x, offset.y, offset.z);
  const localTransform = new Ammo.btTransform();
  localTransform.setIdentity();
  localTransform.setOrigin(origin);
  compound.addChildShape(localTransform, shape);
  Ammo.destroy(origin);
  Ammo.destroy(localTransform);
}

function collectBufferMeshes(root: THREE.Object3D): THREE.Mesh[] {
  const meshes: THREE.Mesh[] = [];
  root.traverse((child) => {
    const mesh = child as THREE.Mesh;
    // loaders produce BufferGeometry only; the Geometry side of the union is legacy
    if (mesh.isMesh && (mesh.geometry as THREE.BufferGeometry).isBufferGeometry) {
      meshes.push(mesh);
    }
  });
  return meshes;
}

function positionOf(mesh: THREE.Mesh): THREE.BufferAttribute {
  return (mesh.geometry as THREE.BufferGeometry).getAttribute("position") as THREE.BufferAttribute;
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
