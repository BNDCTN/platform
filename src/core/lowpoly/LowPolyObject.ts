import * as THREE from "three";
import GameObject from "@/core/GameObject";
import { Part, PartRole, mergeParts, roleOf } from "./lowPoly";

export interface AssembledModel {
  root: THREE.Group;
  /** The `solid` parts as one mesh - what a collider is measured from. */
  solid?: THREE.Mesh;
}

export interface AssemblyOptions {
  castsShadows?: boolean;
}

export interface ScatterOptions extends AssemblyOptions {
  /** In place of the entity's own paint, for copies that are lit differently. */
  material?: THREE.Material;
}

export interface Placement {
  x: number;
  z: number;
  y?: number;
  turnDegrees?: number;
  /** Stands the copy up along another axis than the world's y - on the side of a planet, say. The turn is then about that axis. */
  orientation?: THREE.Quaternion;
  scale?: number;
  /** Extra scale along y only, so copies differ in height without getting fatter. */
  tallness?: number;
  /** Multiplies the model's own colors. */
  tint?: THREE.Color;
}

export default abstract class LowPolyObject extends GameObject {
  private litPaint?: THREE.MeshLambertMaterial;
  private glowPaint?: THREE.MeshBasicMaterial;
  private readonly instancedCopies: THREE.InstancedMesh[] = [];

  public dispose(): void {
    // not covered by the tracking helpers: an InstancedMesh owns its per-copy buffers
    this.instancedCopies.forEach((copies) => copies.dispose());
    this.instancedCopies.length = 0;
    super.dispose();
  }

  /**
   * One material for the whole entity: the colors live in the vertices and the
   * facets in the normals. Lambert rather than a physically based material: a
   * matte toy has no highlights to pay for.
   */
  protected get paint(): THREE.MeshLambertMaterial {
    this.litPaint ??= this.track(new THREE.MeshLambertMaterial({ vertexColors: true }));
    return this.litPaint;
  }

  protected get glow(): THREE.MeshBasicMaterial {
    this.glowPaint ??= this.track(new THREE.MeshBasicMaterial({ vertexColors: true }));
    return this.glowPaint;
  }

  protected assemble(parts: readonly Part[], options: AssemblyOptions = {}): AssembledModel {
    const { castsShadows = true } = options;
    const root = new THREE.Group();

    const meshOf = (role: PartRole, material: THREE.Material): THREE.Mesh | undefined => {
      const selected = parts.filter((part) => roleOf(part) === role);
      if (selected.length === 0) {
        return undefined;
      }
      const mesh = new THREE.Mesh(this.trackGeometry(mergeParts(selected)), material);
      root.add(mesh);
      return mesh;
    };

    const solid = meshOf("solid", this.paint);
    const trim = meshOf("trim", this.paint);
    meshOf("glow", this.glow);

    if (castsShadows) {
      [solid, trim].forEach((mesh) => mesh && this.enableShadows(mesh));
    }
    return { root, solid };
  }

  /** Many copies of one model in a single draw call. */
  protected scatter(
    parts: readonly Part[],
    placements: readonly Placement[],
    options: ScatterOptions = {}
  ): THREE.InstancedMesh {
    const { castsShadows = true, material = this.paint } = options;
    const copies = new THREE.InstancedMesh(
      this.trackGeometry(mergeParts(parts)),
      material,
      placements.length
    );
    placements.forEach((placement, index) => {
      copies.setMatrixAt(index, matrixOf(placement));
      if (placement.tint) {
        copies.setColorAt(index, placement.tint);
      }
    });
    copies.castShadow = castsShadows;
    copies.receiveShadow = true;
    this.instancedCopies.push(copies);
    return copies;
  }
}

function matrixOf(placement: Placement): THREE.Matrix4 {
  const { x, y = 0, z, turnDegrees = 0, orientation, scale = 1, tallness = 1 } = placement;
  const turn = new THREE.Quaternion().setFromAxisAngle(
    THREE.Object3D.DEFAULT_UP,
    THREE.MathUtils.degToRad(turnDegrees)
  );
  return new THREE.Matrix4().compose(
    new THREE.Vector3(x, y, z),
    orientation ? turn.premultiply(orientation) : turn,
    new THREE.Vector3(scale, scale * tallness, scale)
  );
}
