import type { Rect, RoomId } from "./layout";

/**
 * Where every piece of furniture stands, as data with no three in it, so a
 * script can prove headless that nothing blocks a door, a rack's reach or a
 * walking route. What a piece looks like is in `models/furniture.ts`.
 */
export type PropId =
  | "bed"
  | "bedsideCabinet"
  | "ivStand"
  | "monitorStand"
  | "ventilator"
  | "privacyScreen"
  | "nurseDesk"
  | "counter"
  | "wardrobe"
  | "sofa"
  | "bench"
  | "plant"
  | "vendingMachine"
  | "waterCooler"
  | "gurney"
  | "instrumentCart"
  | "shelfUnit"
  | "pallet"
  | "crateStack"
  | "ladder"
  | "paintBuckets"
  | "cone"
  | "dustSheet"
  | "plankPile";

/** Along the piece's own x and z, before it is turned. Its front faces +z. */
export const PROP_FOOTPRINTS: Record<PropId, { widthMeters: number; depthMeters: number }> = {
  bed: { widthMeters: 0.95, depthMeters: 2.05 },
  bedsideCabinet: { widthMeters: 0.45, depthMeters: 0.45 },
  ivStand: { widthMeters: 0.3, depthMeters: 0.3 },
  monitorStand: { widthMeters: 0.4, depthMeters: 0.4 },
  ventilator: { widthMeters: 0.5, depthMeters: 0.5 },
  privacyScreen: { widthMeters: 1.6, depthMeters: 0.1 },
  nurseDesk: { widthMeters: 1.8, depthMeters: 0.7 },
  counter: { widthMeters: 1.4, depthMeters: 0.55 },
  wardrobe: { widthMeters: 0.9, depthMeters: 0.5 },
  sofa: { widthMeters: 1.6, depthMeters: 0.7 },
  bench: { widthMeters: 1.6, depthMeters: 0.55 },
  plant: { widthMeters: 0.5, depthMeters: 0.5 },
  vendingMachine: { widthMeters: 0.9, depthMeters: 0.7 },
  waterCooler: { widthMeters: 0.4, depthMeters: 0.4 },
  gurney: { widthMeters: 0.75, depthMeters: 2 },
  instrumentCart: { widthMeters: 0.5, depthMeters: 0.8 },
  shelfUnit: { widthMeters: 2, depthMeters: 0.6 },
  pallet: { widthMeters: 1.2, depthMeters: 1 },
  crateStack: { widthMeters: 0.8, depthMeters: 0.8 },
  ladder: { widthMeters: 0.6, depthMeters: 0.9 },
  paintBuckets: { widthMeters: 0.7, depthMeters: 0.4 },
  cone: { widthMeters: 0.35, depthMeters: 0.35 },
  dustSheet: { widthMeters: 1.5, depthMeters: 1 },
  plankPile: { widthMeters: 1.6, depthMeters: 0.5 },
};

/** Which way the front faces: 0 south, 90 east, 180 north, 270 west. */
export type QuarterTurn = 0 | 90 | 180 | 270;

export interface PropPlacement {
  prop: PropId;
  x: number;
  z: number;
  turnDegrees: QuarterTurn;
}

const put = (prop: PropId, x: number, z: number, turnDegrees: QuarterTurn = 0): PropPlacement => ({
  prop,
  x,
  z,
  turnDegrees,
});

const SOUTH: QuarterTurn = 0;
const EAST: QuarterTurn = 90;
const NORTH: QuarterTurn = 180;
const WEST: QuarterTurn = 270;

/** A bed against a wall takes this much of the floor out from the wall line: half a wall and half a bed. */
const BED_CENTER_FROM_WALL_METERS = 1.18;
const CABINET_BESIDE_BED_METERS = 0.75;

/**
 * The two wards north of the corridor share a plan: four beds with their heads
 * to the north wall, where the camera sees them whole, a desk in the south-west
 * corner and low things along the side walls. The middle stays bare for the
 * room's name and stock tiles, the south-east for the rack and its reach.
 */
function northWard(westWallX: number, bedside: PropId, westWallSeat: PropId): PropPlacement[] {
  const bedsX = [1.2, 3.6, 6.4, 8.8].map((fromWestWall) => westWallX + fromWestWall);
  return [
    ...bedsX.flatMap((x) => [
      put("bed", x, BED_CENTER_FROM_WALL_METERS, SOUTH),
      put("bedsideCabinet", x + CABINET_BESIDE_BED_METERS, 0.4),
      put(bedside, x + CABINET_BESIDE_BED_METERS, 1),
    ]),
    put("privacyScreen", westWallX + 5, 1.2, EAST),
    put(westWallSeat, westWallX + 0.6, 4.8, EAST),
    put("plant", westWallX + 0.55, 3.3),
    put("nurseDesk", westWallX + 1.5, 8.3, EAST),
    put("counter", westWallX + 9.55, 3.5, WEST),
  ];
}

/** Beds with their heads to a side wall, feet toward the middle of the room. */
function bedsAlongSideWall(
  wallX: number,
  isWestWall: boolean,
  bedsZ: readonly number[],
  bedside: readonly PropId[]
): PropPlacement[] {
  const inward = isWestWall ? 1 : -1;
  return bedsZ.flatMap((z) => [
    put("bed", wallX + inward * BED_CENTER_FROM_WALL_METERS, z, isWestWall ? EAST : WEST),
    ...bedside.map((prop, index) =>
      put(prop, wallX + inward * (0.4 + index * 0.72), z - CABINET_BESIDE_BED_METERS)
    ),
  ]);
}

const TERAPIA: PropPlacement[] = [
  ...northWard(18, "ivStand", "sofa"),
  put("wardrobe", 27.55, 5.6, WEST),
];

const KARDIOLOHIIA: PropPlacement[] = [
  ...northWard(30, "monitorStand", "bench"),
  put("instrumentCart", 39.45, 5.4, WEST),
];

const KHIRURHIIA: PropPlacement[] = [
  ...bedsAlongSideWall(22, true, [15.6, 18, 20.4, 22.8], ["bedsideCabinet"]),
  ...bedsAlongSideWall(32, false, [17.8, 20.2, 22.6], ["bedsideCabinet"]),
  put("ivStand", 23.1, 14.85),
  put("ivStand", 23.1, 19.65),
  put("nurseDesk", 28, 22.7, NORTH),
  put("gurney", 25.4, 23.3, EAST),
  put("instrumentCart", 29, 21.6),
];

/** Intensive care: every bed has a ventilator, a monitor and a drip beside it. */
const INTENSIVE_CARE_BEDSIDE: readonly PropId[] = ["ventilator", "monitorStand", "ivStand"];

const REANIMATSIIA: PropPlacement[] = [
  ...bedsAlongSideWall(40, true, [15.6, 18, 20.4, 22.8], INTENSIVE_CARE_BEDSIDE),
  ...bedsAlongSideWall(52, false, [18.4, 20.7, 23], INTENSIVE_CARE_BEDSIDE),
  put("nurseDesk", 46, 22.6, NORTH),
  put("instrumentCart", 44.2, 23.3, EAST),
];

/** Tall shelving goes on the north wall, where it hides nothing but the wall behind it. */
const SKHID: PropPlacement[] = [
  ...[43.4, 45.6, 47.8, 50].map((x) => put("shelfUnit", x, 4.5)),
  put("pallet", 42.85, 6.2, EAST),
  put("pallet", 42.85, 7.6, EAST),
  put("crateStack", 42.7, 9.2),
  put("crateStack", 51.4, 5.6),
];

/** Everything stands south of the doors: the racks, the doors and the way between them stay bare. */
const CENTRAL: PropPlacement[] = [
  put("shelfUnit", 6.5, 14.9, EAST),
  put("crateStack", 6.6, 17.1),
  put("shelfUnit", 15.5, 14.9, WEST),
  put("crateStack", 15.4, 17.1),
  put("pallet", 8.4, 17.2),
  put("pallet", 9.9, 17.2),
  put("nurseDesk", 13, 16.6, NORTH),
];

/** Clear of the curb between z = 9 and 15, where the logist stands to reach the truck bed. */
const RAMP: PropPlacement[] = [
  put("pallet", 1.2, 7.2),
  put("pallet", 2.8, 7.1),
  put("crateStack", 4.6, 7),
  put("pallet", 1.2, 16.9),
  put("crateStack", 5.2, 17.2),
];

/**
 * Against the walls, and never within 2 m of a door: a cart cutting the corner
 * into a doorway must not find a bench there. The two ways in from outside
 * are kept clear across their own width. Anything tall stands on the north
 * wall opposite a gap between two wards, so it hides no rack behind it.
 */
const CORRIDOR: PropPlacement[] = [
  put("bench", 17.8, 10.45),
  put("plant", 19.1, 10.45),
  put("bench", 27.4, 10.45),
  put("vendingMachine", 29, 10.52),
  put("waterCooler", 30, 10.4),
  put("bench", 40, 10.45),
  put("plant", 41.1, 10.45),
  put("bench", 43.6, 10.45),
  put("plant", 52.6, 10.5),

  put("bench", 18.4, 13.55, NORTH),
  put("plant", 20, 13.55),
  put("bench", 21.8, 13.55, NORTH),
  put("bench", 33, 13.55, NORTH),
  put("plant", 34.2, 13.55),
  // the way in from the garden is at x = 36
  put("bench", 38.4, 13.55, NORTH),
  put("gurney", 41, 13.45, EAST),
  put("bench", 51, 13.55, NORTH),
  put("plant", 52.6, 13.5),
];

/** A ward that is shut this shift is being redecorated: the same room, visibly out of use. */
function redecoration(room: Rect): PropPlacement[] {
  const x = (room.minX + room.maxX) / 2;
  const z = (room.minZ + room.maxZ) / 2;
  return [
    put("dustSheet", x - 2.2, z - 0.6),
    put("dustSheet", x + 1.9, z + 0.9, EAST),
    put("ladder", x + 0.4, z - 1.2),
    put("paintBuckets", x - 0.6, z + 0.8),
    put("plankPile", x - 1.8, z + 1.5),
    put("cone", x + 3.2, z - 1.4),
    put("cone", x - 3.4, z + 0.4),
  ];
}

interface RoomFurnishing {
  whenOpen: readonly PropPlacement[];
  /** Left out for a room that simply stands empty when it is shut. */
  whenShut?: (room: Rect) => PropPlacement[];
}

const FURNISHINGS: Record<RoomId, RoomFurnishing> = {
  ramp: { whenOpen: RAMP },
  central: { whenOpen: CENTRAL },
  corridor: { whenOpen: CORRIDOR },
  terapia: { whenOpen: TERAPIA, whenShut: redecoration },
  kardiolohiia: { whenOpen: KARDIOLOHIIA, whenShut: redecoration },
  khirurhiia: { whenOpen: KHIRURHIIA, whenShut: redecoration },
  reanimatsiia: { whenOpen: REANIMATSIIA, whenShut: redecoration },
  skhid: { whenOpen: SKHID, whenShut: redecoration },
};

export function furnishingsFor(
  openRooms: ReadonlySet<RoomId>,
  rooms: Record<RoomId, Rect>
): PropPlacement[] {
  return (Object.keys(FURNISHINGS) as RoomId[]).flatMap((room) => {
    const { whenOpen, whenShut } = FURNISHINGS[room];
    return openRooms.has(room) ? whenOpen : (whenShut?.(rooms[room]) ?? []);
  });
}

/** As many as the accounting model gives the ward: a headless check holds the two together. */
export function bedsOf(room: RoomId): PropPlacement[] {
  return FURNISHINGS[room].whenOpen.filter((placement) => placement.prop === "bed");
}

/** The floor a placed piece covers, its footprint turned with it. */
export function footprintOf(placement: PropPlacement): Rect {
  const { widthMeters, depthMeters } = PROP_FOOTPRINTS[placement.prop];
  const isTurnedSideways = placement.turnDegrees === 90 || placement.turnDegrees === 270;
  const halfX = (isTurnedSideways ? depthMeters : widthMeters) / 2;
  const halfZ = (isTurnedSideways ? widthMeters : depthMeters) / 2;
  return {
    minX: placement.x - halfX,
    maxX: placement.x + halfX,
    minZ: placement.z - halfZ,
    maxZ: placement.z + halfZ,
  };
}
