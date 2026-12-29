import * as THREE from "three";
import LowPolyObject from "@/core/lowpoly/LowPolyObject";
import { Part, mergeParts } from "@/core/lowpoly/lowPoly";
import type Cylinder from "@/game/logistics/model/Cylinder";
import type { CylinderState } from "@/game/logistics/model/Cylinder";
import type Holder from "@/game/logistics/model/Holder";
import type ShiftModel from "@/game/logistics/model/ShiftModel";
import {
  CYLINDER_LEVEL_SLEEVE,
  CYLINDER_SHELL,
  CYLINDER_SHOULDER,
} from "@/game/logistics/models/cylinder";

/** Where a holder's slot is in the world right now; the cart and the truck bed move. */
export type SlotLocator = (
  holder: Holder,
  slotIndex: number,
  target: THREE.Vector3
) => THREE.Vector3;

export const STATE_COLORS: Record<CylinderState, number> = {
  full: 0x45b06c,
  inUse: 0xf0b93a,
  empty: 0xa9b1b8,
};

/** The fullest shift holds 34 at once: 24 of the hospital's and a delivery of 10. */
const MOST_CYLINDERS_DRAWN = 64;
const HOP_SECONDS = 0.2;
const HOP_HEIGHT_METERS = 0.35;
/** A spent cylinder keeps a sliver of sleeve, so its foot does not vanish. */
const LOWEST_SLEEVE_FRACTION = 0.04;

interface Shown {
  holderId: string;
  position: THREE.Vector3;
  hopFrom: THREE.Vector3;
  secondsSinceMoved: number;
  seenOnFrame: number;
}

/**
 * Draws every cylinder of the shift where the accounting says it stands. They
 * have no bodies and are not entities: a cylinder is always in a slot, so
 * three instanced meshes redrawn from the model are all there is to it.
 */
export default class CylinderField extends LowPolyObject {
  private shells?: THREE.InstancedMesh;
  private shoulders?: THREE.InstancedMesh;
  private sleeves?: THREE.InstancedMesh;

  private readonly shown = new Map<number, Shown>();
  private frame = 0;

  private readonly stateColors: Record<CylinderState, THREE.Color> = {
    full: new THREE.Color(STATE_COLORS.full),
    inUse: new THREE.Color(STATE_COLORS.inUse),
    empty: new THREE.Color(STATE_COLORS.empty),
  };
  private readonly slotPosition = new THREE.Vector3();
  private readonly matrix = new THREE.Matrix4();
  private readonly upright = new THREE.Quaternion();
  private readonly scale = new THREE.Vector3();

  constructor(
    private readonly model: ShiftModel,
    private readonly locate: SlotLocator
  ) {
    super();
  }

  public init(): void {
    this.shells = this.instanced(CYLINDER_SHELL);
    this.shoulders = this.instanced(CYLINDER_SHOULDER);
    this.sleeves = this.instanced(CYLINDER_LEVEL_SLEEVE);
  }

  public update(deltaSeconds: number): void {
    this.frame += 1;
    let drawn = 0;
    for (const holder of [this.model.cart, ...this.model.racks]) {
      for (let slot = 0; slot < holder.slotCount && drawn < MOST_CYLINDERS_DRAWN; slot += 1) {
        const cylinder = holder.cylinderAt(slot);
        if (cylinder) {
          this.locate(holder, slot, this.slotPosition);
          this.draw(drawn, cylinder, this.easedPosition(cylinder, holder, deltaSeconds));
          drawn += 1;
        }
      }
    }
    [this.shells, this.shoulders, this.sleeves].forEach((mesh) => finishFrame(mesh, drawn));
    this.forgetUnseen();
  }

  public dispose(): void {
    // not covered by the tracking helpers: an InstancedMesh owns its per-copy buffers
    [this.shells, this.shoulders, this.sleeves].forEach((mesh) => mesh?.dispose());
    super.dispose();
  }

  private instanced(parts: readonly Part[]): THREE.InstancedMesh {
    const mesh = new THREE.InstancedMesh(
      this.trackGeometry(mergeParts(parts)),
      this.paint,
      MOST_CYLINDERS_DRAWN
    );
    mesh.count = 0;
    // the copies move every frame, so the bounds three computes once would go stale
    mesh.frustumCulled = false;
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    this.object3d.add(mesh);
    return mesh;
  }

  /** A cylinder that changed holder hops to its new slot rather than jumping there. */
  private easedPosition(cylinder: Cylinder, holder: Holder, deltaSeconds: number): THREE.Vector3 {
    let shown = this.shown.get(cylinder.id);
    if (!shown) {
      shown = {
        holderId: holder.id,
        position: this.slotPosition.clone(),
        hopFrom: this.slotPosition.clone(),
        secondsSinceMoved: HOP_SECONDS,
        seenOnFrame: this.frame,
      };
      this.shown.set(cylinder.id, shown);
    }
    if (shown.holderId !== holder.id) {
      shown.holderId = holder.id;
      shown.hopFrom.copy(shown.position);
      shown.secondsSinceMoved = 0;
    }
    shown.seenOnFrame = this.frame;
    shown.secondsSinceMoved = Math.min(HOP_SECONDS, shown.secondsSinceMoved + deltaSeconds);

    const progress = THREE.MathUtils.smoothstep(shown.secondsSinceMoved / HOP_SECONDS, 0, 1);
    shown.position.lerpVectors(shown.hopFrom, this.slotPosition, progress);
    shown.position.y += Math.sin(progress * Math.PI) * HOP_HEIGHT_METERS;
    return shown.position;
  }

  private draw(index: number, cylinder: Cylinder, position: THREE.Vector3): void {
    const color = this.stateColors[cylinder.state];

    this.matrix.compose(position, this.upright, this.scale.set(1, 1, 1));
    this.shells?.setMatrixAt(index, this.matrix);
    this.shoulders?.setMatrixAt(index, this.matrix);
    this.shoulders?.setColorAt(index, color);

    const level = THREE.MathUtils.clamp(cylinder.fractionFull, LOWEST_SLEEVE_FRACTION, 1);
    this.matrix.compose(position, this.upright, this.scale.set(1, level, 1));
    this.sleeves?.setMatrixAt(index, this.matrix);
    this.sleeves?.setColorAt(index, color);
  }

  /** The truck drives off with what was in its bed; nothing else ever leaves. */
  private forgetUnseen(): void {
    this.shown.forEach((shown, cylinderId) => {
      if (shown.seenOnFrame !== this.frame) {
        this.shown.delete(cylinderId);
      }
    });
  }
}

function finishFrame(mesh: THREE.InstancedMesh | undefined, drawn: number): void {
  if (!mesh) {
    return;
  }
  mesh.count = drawn;
  mesh.instanceMatrix.needsUpdate = true;
  if (mesh.instanceColor) {
    mesh.instanceColor.needsUpdate = true;
  }
}
