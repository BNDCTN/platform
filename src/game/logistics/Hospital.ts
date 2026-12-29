import * as THREE from "three";
import LowPolyObject from "@/core/lowpoly/LowPolyObject";
import { Part, box } from "@/core/lowpoly/lowPoly";
import type PhysicsSystem from "@/core/systems/PhysicsSystem";
import { WALL } from "./constants";
import { FLOOR, RoomId, WallPiece, WallPieceKind, centerOf, wallPieces } from "./layout";

const WALL_COLORS: Record<WallPieceKind, number> = {
  wall: 0xf3efe6,
  curb: 0x8f999f,
  closedDoor: 0x9aa4ab,
};
/** A darker coping along the top of every wall, which is what outlines the rooms from above. */
const COPING = { overhangMeters: 0.04, heightMeters: 0.06, color: 0xcfc8b8 };
const WALL_HEIGHTS_METERS: Record<WallPieceKind, number> = {
  wall: WALL.heightMeters,
  curb: WALL.curbHeightMeters,
  closedDoor: WALL.heightMeters,
};

/** Wider than the floor plan by far, so nothing that leaves a room by accident falls out of the world. */
const FLOOR_COLLIDER_SIZE_METERS = { x: 220, z: 160 };
const FLOOR_COLLIDER_THICKNESS_METERS = 1;

/** Physical units and no tone mapping: together these stop just short of clipping a pale floor to white. */
const SKY_FILL = { color: 0xffffff, groundColor: 0xd9e2e7, intensity: 1.2 };
const SUN = { color: 0xfff4e0, intensity: 1.8, offsetMeters: new THREE.Vector3(-14, 34, 16) };
const SHADOW = {
  halfWidthMeters: 36,
  halfDepthMeters: 24,
  reachMeters: 90,
  mapTexels: 2048,
  /** About one shadow texel (72 m over 2048), so a lit wall face does not stripe itself. */
  normalBiasMeters: 0.04,
};

/**
 * Walls, the floor the cart rolls on and the light. A room this shift does not
 * use has its doorway walled off, and so has every way in from outside.
 */
export default class Hospital extends LowPolyObject {
  private sun?: THREE.DirectionalLight;

  constructor(
    private readonly physics: PhysicsSystem,
    private readonly openRooms: ReadonlySet<RoomId>
  ) {
    super();
  }

  public init(): void {
    const walls = wallPieces(this.openRooms);
    const shell = [this.floorCollider(), ...walls.map((piece) => this.wallCollider(piece))];
    // a shut doorway is only a collider here: the doors entity draws its leaves closed
    const looks = this.assemble(
      walls.filter((piece) => piece.kind !== "closedDoor").flatMap(wallParts)
    );
    this.object3d.add(looks.root, ...shell);
    this.lightIt();

    this.trackBody(
      this.physics,
      this.physics.createCompoundBoxBody(this.object3d, shell, { friction: 0, entity: this })
    );
  }

  public dispose(): void {
    // the shadow map is a render target of the light's own, which no tracked list knows of
    this.sun?.dispose();
    super.dispose();
  }

  private floorCollider(): THREE.Mesh {
    const center = centerOf(FLOOR);
    return this.colliderBlock(
      new THREE.Vector3(
        FLOOR_COLLIDER_SIZE_METERS.x,
        FLOOR_COLLIDER_THICKNESS_METERS,
        FLOOR_COLLIDER_SIZE_METERS.z
      ),
      new THREE.Vector3(center.x, -FLOOR_COLLIDER_THICKNESS_METERS / 2, center.z)
    );
  }

  private wallCollider(piece: WallPiece): THREE.Mesh {
    const height = WALL_HEIGHTS_METERS[piece.kind];
    return this.colliderBlock(
      new THREE.Vector3(piece.sizeX, height, piece.sizeZ),
      new THREE.Vector3(piece.center.x, height / 2, piece.center.z)
    );
  }

  /** Never drawn: the body is measured from these, the looks are one merged mesh. */
  private colliderBlock(size: THREE.Vector3, center: THREE.Vector3): THREE.Mesh {
    const block = new THREE.Mesh(
      this.trackGeometry(new THREE.BoxGeometry(size.x, size.y, size.z)),
      this.paint
    );
    block.position.copy(center);
    block.visible = false;
    return block;
  }

  private lightIt(): void {
    const floorCenter = centerOf(FLOOR);
    this.object3d.add(
      new THREE.HemisphereLight(SKY_FILL.color, SKY_FILL.groundColor, SKY_FILL.intensity)
    );

    const sun = new THREE.DirectionalLight(SUN.color, SUN.intensity);
    sun.target.position.set(floorCenter.x, 0, floorCenter.z);
    sun.position.copy(sun.target.position).add(SUN.offsetMeters);
    sun.castShadow = true;
    sun.shadow.mapSize.set(SHADOW.mapTexels, SHADOW.mapTexels);
    sun.shadow.camera.left = -SHADOW.halfWidthMeters;
    sun.shadow.camera.right = SHADOW.halfWidthMeters;
    sun.shadow.camera.top = SHADOW.halfDepthMeters;
    sun.shadow.camera.bottom = -SHADOW.halfDepthMeters;
    sun.shadow.camera.far = SHADOW.reachMeters;
    sun.shadow.normalBias = SHADOW.normalBiasMeters;
    this.object3d.add(sun, sun.target);
    this.sun = sun;
  }
}

function wallParts(piece: WallPiece): Part[] {
  const height = WALL_HEIGHTS_METERS[piece.kind];
  const wall: Part = {
    shape: box(piece.sizeX, height, piece.sizeZ),
    at: [piece.center.x, height / 2, piece.center.z],
    color: WALL_COLORS[piece.kind],
  };
  if (piece.kind !== "wall") {
    return [wall];
  }
  const coping: Part = {
    shape: box(
      piece.sizeX + COPING.overhangMeters * 2,
      COPING.heightMeters,
      piece.sizeZ + COPING.overhangMeters * 2
    ),
    at: [piece.center.x, height + COPING.heightMeters / 2, piece.center.z],
    color: COPING.color,
  };
  return [wall, coping];
}
