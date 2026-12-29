import * as THREE from "three";
import LowPolyObject from "@/core/lowpoly/LowPolyObject";
import { Part, box, mergeParts } from "@/core/lowpoly/lowPoly";
import { DOOR_WIDTH_METERS, WALL } from "./constants";
import type FloorClock from "./FloorClock";
import { DOORS, ENTRANCES, RoomId, WallOpening } from "./layout";

const GLASS = 0xbfe3f2;
const FRAME = 0x7d8c97;
const LEAF_WIDTH_METERS = DOOR_WIDTH_METERS / 2;
/** Lower than the wall, so an open leaf is wholly inside the wall it slid into. */
const LEAF_HEIGHT_METERS = 1;

/** One leaf, its origin on the floor under its middle, lying along x. */
const LEAF: readonly Part[] = [
  { shape: box(LEAF_WIDTH_METERS - 0.08, 0.86, 0.04), at: [0, 0.52, 0], color: GLASS },
  { shape: box(LEAF_WIDTH_METERS, 0.1, 0.06), at: [0, 0.05, 0], color: FRAME },
  { shape: box(LEAF_WIDTH_METERS, 0.06, 0.06), at: [0, LEAF_HEIGHT_METERS - 0.03, 0], color: FRAME },
  { shape: box(0.05, LEAF_HEIGHT_METERS, 0.06), at: [LEAF_WIDTH_METERS / 2 - 0.025, 0.5, 0], color: FRAME, mirrored: true },
];

/** A post capping the wall at each side of the doorway; it stands on the wall's end, so the way through is no narrower. */
const POST = { widthMeters: 0.14, heightMeters: 1.32, color: 0x8f9aa3 };
const POST_DEPTH_METERS = WALL.thicknessMeters + 0.08;

const OPENS_WITHIN_METERS = 2.8;
/** Quicker than the logist covers the distance the door opens at, so the cart never meets a leaf. */
const TRAVEL_SECONDS = 0.35;
const SHUT_ROOM_TINT = new THREE.Color(0xa7adb2);
const IN_USE_TINT = new THREE.Color(0xffffff);
const LEAVES_PER_DOOR = [-1, 1];

interface Doorway {
  opening: WallOpening;
  opens: boolean;
  tint: THREE.Color;
  /** 0 shut to 1 slid wholly into the wall. */
  openness: number;
}

/**
 * Glass doors that slide into the wall as anyone comes up to them. They are
 * only looks: an open doorway has no collider, while a room shut for the shift
 * and the ways in from outside are walled off by the hospital's own body
 * behind leaves that stay closed.
 */
export default class SlidingDoors extends LowPolyObject {
  private readonly doorways: Doorway[];
  private leaves?: THREE.InstancedMesh;

  private readonly placement = new THREE.Matrix4();
  private readonly position = new THREE.Vector3();
  private readonly turn = new THREE.Quaternion();
  private readonly unscaled = new THREE.Vector3(1, 1, 1);

  constructor(
    openRooms: ReadonlySet<RoomId>,
    private readonly opensFor: readonly THREE.Object3D[],
    private readonly clock: FloorClock
  ) {
    super();
    this.doorways = [
      ...DOORS.map((door) => {
        const isInUse = openRooms.has(door.leadsTo);
        return { opening: door, opens: isInUse, tint: isInUse ? IN_USE_TINT : SHUT_ROOM_TINT };
      }),
      ...ENTRANCES.map((entrance) => ({ opening: entrance, opens: false, tint: IN_USE_TINT })),
    ].map((doorway) => ({ ...doorway, openness: 0 }));
  }

  public init(): void {
    this.leaves = new THREE.InstancedMesh(
      this.trackGeometry(mergeParts(LEAF)),
      this.paint,
      this.doorways.length * LEAVES_PER_DOOR.length
    );
    this.leaves.castShadow = true;
    this.leaves.receiveShadow = true;
    this.doorways.forEach((doorway, index) => {
      LEAVES_PER_DOOR.forEach((_side, leaf) =>
        this.leaves?.setColorAt(index * LEAVES_PER_DOOR.length + leaf, doorway.tint)
      );
      this.placeLeaves(doorway, index);
    });
    this.object3d.add(this.leaves, this.assemble(this.doorways.flatMap(posts)).root);
  }

  public update(deltaSeconds: number): void {
    if (this.clock.isStopped || !this.leaves) {
      return;
    }
    const largestStep = deltaSeconds / TRAVEL_SECONDS;
    this.doorways.forEach((doorway, index) => {
      const wanted = doorway.opens && this.isSomeoneNear(doorway.opening) ? 1 : 0;
      if (wanted === doorway.openness) {
        return;
      }
      doorway.openness += THREE.MathUtils.clamp(
        wanted - doorway.openness,
        -largestStep,
        largestStep
      );
      this.placeLeaves(doorway, index);
    });
    this.leaves.instanceMatrix.needsUpdate = true;
  }

  public dispose(): void {
    // not covered by the tracking helpers: an InstancedMesh owns its per-copy buffers
    this.leaves?.dispose();
    super.dispose();
  }

  private isSomeoneNear(door: WallOpening): boolean {
    return this.opensFor.some(
      ({ position }) =>
        Math.hypot(position.x - door.x, position.z - door.z) < OPENS_WITHIN_METERS
    );
  }

  private placeLeaves({ opening: door, openness }: Doorway, doorwayIndex: number): void {
    const alongWall = door.wallRunsAlong;
    this.turn.setFromAxisAngle(THREE.Object3D.DEFAULT_UP, alongWall === "x" ? 0 : Math.PI / 2);
    LEAVES_PER_DOOR.forEach((side, leaf) => {
      this.position.set(door.x, 0, door.z);
      this.position[alongWall] += side * LEAF_WIDTH_METERS * (0.5 + openness);
      this.placement.compose(this.position, this.turn, this.unscaled);
      this.leaves?.setMatrixAt(doorwayIndex * LEAVES_PER_DOOR.length + leaf, this.placement);
    });
  }
}

function posts({ opening: door }: Doorway): Part[] {
  const alongX = door.wallRunsAlong === "x";
  return LEAVES_PER_DOOR.map((side): Part => {
    const fromDoor = side * (DOOR_WIDTH_METERS / 2 + POST.widthMeters / 2);
    return {
      shape: box(
        alongX ? POST.widthMeters : POST_DEPTH_METERS,
        POST.heightMeters,
        alongX ? POST_DEPTH_METERS : POST.widthMeters
      ),
      at: [door.x + (alongX ? fromDoor : 0), POST.heightMeters / 2, door.z + (alongX ? 0 : fromDoor)],
      color: POST.color,
    };
  });
}
