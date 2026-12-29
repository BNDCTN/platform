import * as THREE from "three";
import LowPolyObject, { AssembledModel } from "@/core/lowpoly/LowPolyObject";
import { BOULDER, CRATE, HAY_BALE } from "@/game/shooter/models/scenery";
import type { Part } from "@/core/lowpoly/lowPoly";
import type PhysicsSystem from "@/core/systems/PhysicsSystem";

interface CoverPiece {
  parts: readonly Part[];
  x: number;
  z: number;
  /** Height of its base, for a piece stacked on another. */
  y?: number;
  turnDegrees?: number;
  scale?: number;
}

const CRATE_EDGE_METERS = 1;

/**
 * Kept out of the lane between the player's start and the target grid, and off
 * every target's spawn column - a piece overlapping one there throws it across
 * the arena on the first physics step.
 */
const PIECES: readonly CoverPiece[] = [
  { parts: CRATE, x: 9, z: 24, turnDegrees: 12 },
  { parts: CRATE, x: 10.3, z: 24.4, turnDegrees: -8 },
  { parts: CRATE, x: 9.6, z: 24.2, y: CRATE_EDGE_METERS, turnDegrees: 30 },
  { parts: BOULDER, x: -10, z: 22, turnDegrees: 200, scale: 0.9 },

  { parts: BOULDER, x: -23, z: 6, turnDegrees: 40, scale: 1.7 },
  { parts: BOULDER, x: -26, z: 9.5, turnDegrees: 130 },
  { parts: HAY_BALE, x: 21, z: 10, turnDegrees: 20 },
  { parts: HAY_BALE, x: 23.2, z: 10.6, turnDegrees: 95 },
  { parts: CRATE, x: 22, z: 12.6, turnDegrees: 50 },

  { parts: HAY_BALE, x: -21, z: -14, turnDegrees: 80 },
  { parts: BOULDER, x: 24, z: -20, turnDegrees: 300, scale: 1.3 },
  { parts: BOULDER, x: -31, z: -33, turnDegrees: 10, scale: 2.1 },
  { parts: HAY_BALE, x: 30, z: -36, turnDegrees: 160 },
  { parts: CRATE, x: -4, z: -36, turnDegrees: 20 },
  { parts: CRATE, x: -2.7, z: -36.3, turnDegrees: -15 },
];

/** Everything in the arena solid enough to stop a round, as one static body. */
export default class Cover extends LowPolyObject {
  constructor(private readonly physics: PhysicsSystem) {
    super();
  }

  public init(): void {
    const pieces = PIECES.map((piece) => this.buildPiece(piece));
    const colliderSources = pieces.flatMap(({ solid }) => (solid ? [solid] : []));
    this.object3d.add(...pieces.map(({ root }) => root));

    this.trackBody(
      this.physics,
      this.physics.createCompoundBoxBody(this.object3d, colliderSources, {
        friction: 0.8,
        entity: this,
      })
    );
  }

  private buildPiece(piece: CoverPiece): AssembledModel {
    const { parts, x, y = 0, z, turnDegrees = 0, scale = 1 } = piece;
    const model = this.assemble(parts);
    model.root.position.set(x, y, z);
    model.root.rotation.y = THREE.MathUtils.degToRad(turnDegrees);
    model.root.scale.setScalar(scale);
    return model;
  }
}
