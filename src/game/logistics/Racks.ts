import * as THREE from "three";
import LowPolyObject from "@/core/lowpoly/LowPolyObject";
import { Part, box } from "@/core/lowpoly/lowPoly";
import type PhysicsSystem from "@/core/systems/PhysicsSystem";
import type { RackKind } from "@/game/logistics/model/Holder";
import { RACK_BASE_HEIGHT_METERS } from "./constants";
import { Rect, centerOf, rackFootprint } from "./layout";

export interface RackSpec {
  id: string;
  kind: RackKind;
  slotCount: number;
}

const STEEL = 0x74848e;
/** The return rack is the one place empties belong, so it alone is painted differently. */
const RETURN_RACK_AMBER = 0xb39a6b;
const POST_COLOR = 0x4f5c65;
const POST = { widthMeters: 0.08, heightMeters: 0.62 };
/** Tall enough to stop the cart; the cylinders standing on it are not bodies at all. */
const COLLIDER_HEIGHT_METERS = 1;

/** The fixed racks of one shift: their looks, and one static body that keeps the cart out of them. */
export default class Racks extends LowPolyObject {
  constructor(
    private readonly physics: PhysicsSystem,
    private readonly racks: readonly RackSpec[]
  ) {
    super();
  }

  public init(): void {
    const footprints = this.racks.map((rack) => rackFootprint(rack.id, rack.slotCount));
    const colliders = footprints.map((footprint) => this.collider(footprint));
    const looks = this.assemble(
      this.racks.flatMap((rack, index) => rackParts(footprints[index], rack.kind))
    );
    this.object3d.add(looks.root, ...colliders);

    this.trackBody(
      this.physics,
      this.physics.createCompoundBoxBody(this.object3d, colliders, { friction: 0, entity: this })
    );
  }

  private collider(footprint: Rect): THREE.Mesh {
    const center = centerOf(footprint);
    const block = new THREE.Mesh(
      this.trackGeometry(
        new THREE.BoxGeometry(
          footprint.maxX - footprint.minX,
          COLLIDER_HEIGHT_METERS,
          footprint.maxZ - footprint.minZ
        )
      ),
      this.paint
    );
    block.position.set(center.x, COLLIDER_HEIGHT_METERS / 2, center.z);
    block.visible = false;
    return block;
  }
}

function rackParts(footprint: Rect, kind: RackKind): Part[] {
  const center = centerOf(footprint);
  const width = footprint.maxX - footprint.minX;
  const depth = footprint.maxZ - footprint.minZ;

  const base: Part = {
    shape: box(width + POST.widthMeters * 2, RACK_BASE_HEIGHT_METERS, depth),
    at: [center.x, RACK_BASE_HEIGHT_METERS / 2, center.z],
    color: kind === "centralReturnRack" ? RETURN_RACK_AMBER : STEEL,
  };
  const endPost = (x: number): Part => ({
    shape: box(POST.widthMeters, POST.heightMeters, depth),
    at: [x, POST.heightMeters / 2, center.z],
    color: POST_COLOR,
  });
  return [
    base,
    endPost(footprint.minX - POST.widthMeters / 2),
    endPost(footprint.maxX + POST.widthMeters / 2),
  ];
}
