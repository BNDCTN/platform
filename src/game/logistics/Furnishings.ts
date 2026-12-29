import * as THREE from "three";
import type { Placement } from "@/core/lowpoly/LowPolyObject";
import { Random, between, seededRandom } from "@/core/seededRandom";
import type PhysicsSystem from "@/core/systems/PhysicsSystem";
import { FURNITURE } from "@/game/logistics/models/furniture";
import type FloorClock from "./FloorClock";
import InstancedScenery from "./InstancedScenery";
import { PropId, PropPlacement, footprintOf } from "./furnishingPlan";
import { centerOf } from "./layout";

/** Tall enough to stop the cart, which is all a piece of furniture has to do. */
const COLLIDER_HEIGHT_METERS = 1;

/**
 * Brightness each copy is multiplied by, so a row of the same thing is not a
 * row of clones. Left out: things whose color means something, or is white.
 */
const SHADE_RANGES: Partial<Record<PropId, readonly [number, number]>> = {
  plant: [0.8, 1.12],
  pallet: [0.86, 1.05],
  crateStack: [0.86, 1.06],
  shelfUnit: [0.9, 1.04],
  bench: [0.9, 1.05],
  dustSheet: [0.92, 1.02],
};

/** Too small for their shadow to be worth a second draw. */
const CASTS_NO_SHADOW: ReadonlySet<PropId> = new Set<PropId>([
  "bedsideCabinet",
  "ivStand",
  "monitorStand",
  "paintBuckets",
  "cone",
  "plankPile",
]);

/** Screens breathe a little, slowly enough to be felt rather than watched. */
const SCREEN_PULSES_PER_SECOND = 0.7;
const SCREEN_DIMMEST = 0.8;

const LAYOUT_SEED = 41;

/**
 * Everything that furnishes the rooms: one instanced mesh per kind of piece,
 * and one static body that keeps the cart out of all of them.
 */
export default class Furnishings extends InstancedScenery {
  private screenSeconds = 0;

  constructor(
    private readonly physics: PhysicsSystem,
    private readonly placements: readonly PropPlacement[],
    private readonly clock: FloorClock
  ) {
    super();
  }

  public init(): void {
    const random = seededRandom(LAYOUT_SEED);
    const colliders = this.placements.map((placement) => this.collider(placement));
    this.object3d.add(...this.piecesByKind(random), ...colliders);

    this.trackBody(
      this.physics,
      this.physics.createCompoundBoxBody(this.object3d, colliders, { friction: 0, entity: this })
    );
  }

  public update(deltaSeconds: number): void {
    if (this.clock.isStopped) {
      return;
    }
    this.screenSeconds += deltaSeconds;
    const pulse = 0.5 + 0.5 * Math.sin(this.screenSeconds * SCREEN_PULSES_PER_SECOND * Math.PI * 2);
    this.glow.color.setScalar(SCREEN_DIMMEST + (1 - SCREEN_DIMMEST) * pulse);
  }

  private piecesByKind(random: Random): THREE.InstancedMesh[] {
    const kinds = [...new Set(this.placements.map((placement) => placement.prop))];
    return kinds.flatMap((prop) => {
      const copies = this.placements
        .filter((placement) => placement.prop === prop)
        .map((placement) => shadedCopy(placement, random));
      return this.copiesOf(FURNITURE[prop], copies, !CASTS_NO_SHADOW.has(prop));
    });
  }

  /** Never drawn: the body is measured from these, the looks are instanced. */
  private collider(placement: PropPlacement): THREE.Mesh {
    const footprint = footprintOf(placement);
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

function shadedCopy(placement: PropPlacement, random: Random): Placement {
  const shades = SHADE_RANGES[placement.prop];
  return {
    x: placement.x,
    z: placement.z,
    turnDegrees: placement.turnDegrees,
    tint: shades && new THREE.Color().setScalar(between(random, ...shades)),
  };
}
