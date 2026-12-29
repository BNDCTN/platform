import { DOOR_WIDTH_METERS, SLOT_PITCH_METERS, WALL } from "./constants";
import type { LocationId } from "@/game/logistics/model/LevelDefinition";
import { CENTRAL_RETURN_RACK_ID } from "@/game/logistics/model/ShiftModel";

/**
 * One floor of one building, 54 m by 24 m. x runs east and z runs south from
 * the north-west corner, so the plan reads the same as the screen: the camera
 * keeps north at the top.
 */
export type RoomId = LocationId | "ramp" | "corridor";

export interface FloorPoint {
  x: number;
  z: number;
}

export interface Rect {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
}

export const FLOOR: Rect = { minX: 0, maxX: 54, minZ: 0, maxZ: 24 };

export const ROOMS: Record<RoomId, Rect> = {
  ramp: { minX: 0, maxX: 6, minZ: 6, maxZ: 18 },
  central: { minX: 6, maxX: 16, minZ: 6, maxZ: 18 },
  corridor: { minX: 16, maxX: 54, minZ: 10, maxZ: 14 },
  terapia: { minX: 18, maxX: 28, minZ: 0, maxZ: 10 },
  kardiolohiia: { minX: 30, maxX: 40, minZ: 0, maxZ: 10 },
  skhid: { minX: 42, maxX: 52, minZ: 4, maxZ: 10 },
  khirurhiia: { minX: 22, maxX: 32, minZ: 14, maxZ: 24 },
  reanimatsiia: { minX: 40, maxX: 52, minZ: 14, maxZ: 24 },
};

/** A gap in a wall that a pair of glass leaves stands in. */
export interface WallOpening extends FloorPoint {
  /** The direction of the wall the opening is cut into. */
  wallRunsAlong: "x" | "z";
}

export interface Door extends WallOpening {
  /** The door stays shut on a shift that does not use this room. */
  leadsTo: RoomId;
}

/**
 * The ramp's only door opens into the central store, so every cylinder going
 * back to the supplier passes the central store's reader on the way.
 */
export const DOORS: readonly Door[] = [
  { x: 6, z: 12, wallRunsAlong: "z", leadsTo: "ramp" },
  { x: 16, z: 12, wallRunsAlong: "z", leadsTo: "central" },
  { x: 23, z: 10, wallRunsAlong: "x", leadsTo: "terapia" },
  { x: 35, z: 10, wallRunsAlong: "x", leadsTo: "kardiolohiia" },
  { x: 48, z: 10, wallRunsAlong: "x", leadsTo: "skhid" },
  { x: 27, z: 14, wallRunsAlong: "x", leadsTo: "khirurhiia" },
  { x: 46, z: 14, wallRunsAlong: "x", leadsTo: "reanimatsiia" },
];

export interface Entrance extends WallOpening {
  /** Which way is out: 0 south, 90 east, as the furnishing plan turns things. */
  facesDegrees: 0 | 90;
  /** Only where a roof hides nothing: seen from the south, one on a south wall hides its door. */
  hasCanopy: boolean;
}

/**
 * The ways in from outside: where the garden path meets the corridor, and at
 * its east end, on the apron where patient transport pulls up. Nobody passes
 * through one during a shift, so the wall's body runs on behind leaves that
 * stay shut.
 */
export const ENTRANCES: readonly Entrance[] = [
  { x: 36, z: 14, wallRunsAlong: "x", facesDegrees: 0, hasCanopy: false },
  { x: 54, z: 12, wallRunsAlong: "z", facesDegrees: 90, hasCanopy: true },
];

interface WallLine {
  from: FloorPoint;
  to: FloorPoint;
  /** A low edge to stop the cart at, where a full wall would hide the truck. */
  isCurb?: boolean;
}

const wall = (fromX: number, fromZ: number, toX: number, toZ: number): WallLine => ({
  from: { x: fromX, z: fromZ },
  to: { x: toX, z: toZ },
});

/** Each line runs west to east or north to south. */
const WALL_LINES: readonly WallLine[] = [
  wall(18, 0, 28, 0),
  wall(30, 0, 40, 0),
  wall(42, 4, 52, 4),
  wall(0, 6, 16, 6),
  wall(16, 10, 54, 10),
  wall(16, 14, 54, 14),
  wall(0, 18, 16, 18),
  wall(22, 24, 32, 24),
  wall(40, 24, 52, 24),

  { ...wall(0, 6, 0, 18), isCurb: true },
  wall(6, 6, 6, 18),
  wall(16, 6, 16, 18),
  wall(18, 0, 18, 10),
  wall(28, 0, 28, 10),
  wall(30, 0, 30, 10),
  wall(40, 0, 40, 10),
  wall(42, 4, 42, 10),
  wall(52, 4, 52, 10),
  wall(22, 14, 22, 24),
  wall(32, 14, 32, 24),
  wall(40, 14, 40, 24),
  wall(52, 14, 52, 24),
  wall(54, 10, 54, 14),
];

export type WallPieceKind = "wall" | "curb" | "closedDoor";

export interface WallPiece {
  center: FloorPoint;
  sizeX: number;
  sizeZ: number;
  kind: WallPieceKind;
}

/** Every stretch of wall as a box, with a gap left at each door that is open this shift. */
export function wallPieces(openRooms: ReadonlySet<RoomId>): WallPiece[] {
  const openings: WalledOpening[] = [
    ...DOORS.map((door) => ({ ...door, isWalledOff: !openRooms.has(door.leadsTo) })),
    ...ENTRANCES.map((entrance) => ({ ...entrance, isWalledOff: true })),
  ];
  return WALL_LINES.flatMap((line) => piecesOf(line, openings));
}

interface WalledOpening extends WallOpening {
  isWalledOff: boolean;
}

function piecesOf(line: WallLine, openings: readonly WalledOpening[]): WallPiece[] {
  const runsAlong = line.from.z === line.to.z ? "x" : "z";
  const acrossAt = runsAlong === "x" ? line.from.z : line.from.x;
  // lengthened by half a thickness at each end so corners close
  const start = line.from[runsAlong] - WALL.thicknessMeters / 2;
  const end = line.to[runsAlong] + WALL.thicknessMeters / 2;

  const inThisLine = openings
    .filter(
      (opening) =>
        opening.wallRunsAlong === runsAlong &&
        (runsAlong === "x" ? opening.z : opening.x) === acrossAt &&
        opening[runsAlong] > start &&
        opening[runsAlong] < end
    )
    .sort((a, b) => a[runsAlong] - b[runsAlong]);

  const pieceBetween = (from: number, to: number, kind: WallPieceKind): WallPiece => {
    const middle = (from + to) / 2;
    const length = to - from;
    return runsAlong === "x"
      ? { center: { x: middle, z: acrossAt }, sizeX: length, sizeZ: WALL.thicknessMeters, kind }
      : { center: { x: acrossAt, z: middle }, sizeX: WALL.thicknessMeters, sizeZ: length, kind };
  };

  const solidKind: WallPieceKind = line.isCurb ? "curb" : "wall";
  const pieces: WallPiece[] = [];
  let solidFrom = start;
  inThisLine.forEach((opening) => {
    const gapFrom = opening[runsAlong] - DOOR_WIDTH_METERS / 2;
    const gapTo = opening[runsAlong] + DOOR_WIDTH_METERS / 2;
    pieces.push(pieceBetween(solidFrom, gapFrom, solidKind));
    if (opening.isWalledOff) {
      pieces.push(pieceBetween(gapFrom, gapTo, "closedDoor"));
    }
    solidFrom = gapTo;
  });
  pieces.push(pieceBetween(solidFrom, end, solidKind));
  return pieces;
}

interface RackPlacement {
  /** Center of slot 0, at the wall the rack stands against. */
  firstSlot: FloorPoint;
  /** Which way further rows step away from that wall: +1 south, -1 north. */
  rowStepZ: 1 | -1;
}

/**
 * Racks stand just inside each door, about 3 m of walking from it, which is
 * the allowance the level balance was simulated with.
 */
const RACK_PLACEMENTS: Record<string, RackPlacement> = {
  central: { firstSlot: { x: 11.5, z: 6.5 }, rowStepZ: 1 },
  [CENTRAL_RETURN_RACK_ID]: { firstSlot: { x: 7, z: 6.5 }, rowStepZ: 1 },
  terapia: { firstSlot: { x: 24.85, z: 9.5 }, rowStepZ: -1 },
  kardiolohiia: { firstSlot: { x: 36.85, z: 9.5 }, rowStepZ: -1 },
  skhid: { firstSlot: { x: 49.85, z: 9.5 }, rowStepZ: -1 },
  khirurhiia: { firstSlot: { x: 28.85, z: 14.5 }, rowStepZ: 1 },
  reanimatsiia: { firstSlot: { x: 47.85, z: 14.5 }, rowStepZ: 1 },
};

const LONGEST_SINGLE_ROW_SLOTS = 6;

/** A rack too long for one row is split into two equal ones. */
export function slotColumns(slotCount: number): number {
  return slotCount > LONGEST_SINGLE_ROW_SLOTS ? Math.ceil(slotCount / 2) : slotCount;
}

export function rackSlotPoint(rackId: string, slotCount: number, slotIndex: number): FloorPoint {
  const { firstSlot, rowStepZ } = RACK_PLACEMENTS[rackId];
  const columns = slotColumns(slotCount);
  return {
    x: firstSlot.x + (slotIndex % columns) * SLOT_PITCH_METERS,
    z: firstSlot.z + Math.floor(slotIndex / columns) * SLOT_PITCH_METERS * rowStepZ,
  };
}

export function rackFootprint(rackId: string, slotCount: number): Rect {
  const first = rackSlotPoint(rackId, slotCount, 0);
  const last = rackSlotPoint(rackId, slotCount, slotCount - 1);
  const columns = slotColumns(slotCount);
  const halfSlot = SLOT_PITCH_METERS / 2;
  return {
    minX: first.x - halfSlot,
    maxX: first.x + (columns - 1) * SLOT_PITCH_METERS + halfSlot,
    minZ: Math.min(first.z, last.z) - halfSlot,
    maxZ: Math.max(first.z, last.z) + halfSlot,
  };
}

/**
 * Whether someone this far from every wall can stand here: inside a room, or
 * in a doorway between two.
 */
export function isOpenFloor(point: FloorPoint, clearanceMeters: number): boolean {
  const isInARoom = Object.values(ROOMS).some((room) =>
    contains(grownBy(room, -clearanceMeters), point)
  );
  return isInARoom || DOORS.some((door) => contains(doorway(door, clearanceMeters), point));
}

/** Open floor that none of these things stands on, for someone who keeps this far from each of them. */
export function standingRoom(
  obstacles: readonly Rect[],
  clearanceMeters: number
): (point: FloorPoint) => boolean {
  const keptClear = obstacles.map((obstacle) => grownBy(obstacle, clearanceMeters));
  return (point) =>
    isOpenFloor(point, clearanceMeters) && !keptClear.some((rect) => contains(rect, point));
}

/** The strip through the wall that joins the two rooms' open floor. */
function doorway(door: Door, clearanceMeters: number): Rect {
  const alongWall = DOOR_WIDTH_METERS / 2 - clearanceMeters;
  const halfX = door.wallRunsAlong === "x" ? alongWall : clearanceMeters;
  const halfZ = door.wallRunsAlong === "x" ? clearanceMeters : alongWall;
  return { minX: door.x - halfX, maxX: door.x + halfX, minZ: door.z - halfZ, maxZ: door.z + halfZ };
}

export function grownBy(rect: Rect, meters: number): Rect {
  return {
    minX: rect.minX - meters,
    maxX: rect.maxX + meters,
    minZ: rect.minZ - meters,
    maxZ: rect.maxZ + meters,
  };
}

export function contains(rect: Rect, point: FloorPoint): boolean {
  return (
    point.x >= rect.minX && point.x <= rect.maxX && point.z >= rect.minZ && point.z <= rect.maxZ
  );
}

export function centerOf(rect: Rect): FloorPoint {
  return { x: (rect.minX + rect.maxX) / 2, z: (rect.minZ + rect.maxZ) / 2 };
}

export function nearestPointOf(rect: Rect, point: FloorPoint): FloorPoint {
  return {
    x: Math.min(Math.max(point.x, rect.minX), rect.maxX),
    z: Math.min(Math.max(point.z, rect.minZ), rect.maxZ),
  };
}

export function distanceToRect(point: FloorPoint, rect: Rect): number {
  const outsideX = Math.max(rect.minX - point.x, 0, point.x - rect.maxX);
  const outsideZ = Math.max(rect.minZ - point.z, 0, point.z - rect.maxZ);
  return Math.hypot(outsideX, outsideZ);
}
