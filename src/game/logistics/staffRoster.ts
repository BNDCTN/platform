import type { RoomId } from "./layout";

/**
 * Who else works on the floor and where they walk, as data with no three in
 * it. They are staff only: the patients stay in their beds.
 */
export type StaffRole = "nurse" | "doctor" | "storekeeper" | "cleaner";
export type PushedThing = "medicineCart" | "cleaningCart";

export interface Waypoint {
  x: number;
  z: number;
  /** Stands here this long before walking on. */
  pauseSeconds?: number;
  /** Which way to stand while paused: 0 south, 90 east, 180 north, 270 west. */
  facingDegrees?: number;
}

export interface StaffPosting {
  role: StaffRole;
  /** On shift only when every one of these rooms is in use. */
  worksIn: readonly RoomId[];
  /** Walked round and round. A single point is someone who stays at a desk. */
  route: readonly Waypoint[];
  walkingSpeedMps: number;
  pushes?: PushedThing;
}

const AT_A_DESK_SECONDS = 3600;
const UNHURRIED_MPS = 1;
const BRISK_MPS = 1.2;
const MOPPING_MPS = 0.6;

const SOUTH = 0;
const EAST = 90;
const NORTH = 180;
const WEST = 270;

const at = (x: number, z: number, pauseSeconds?: number, facingDegrees?: number): Waypoint => ({
  x,
  z,
  pauseSeconds,
  facingDegrees,
});

const atDesk = (role: StaffRole, room: RoomId, x: number, z: number, facing: number): StaffPosting => ({
  role,
  worksIn: [room],
  route: [at(x, z, AT_A_DESK_SECONDS, facing)],
  walkingSpeedMps: UNHURRIED_MPS,
});

/**
 * Corridor walkers keep to two lanes, z = 11.2 westward and 12.8 eastward,
 * which leave the benches on both walls a figure's width away. Routes inside a
 * room run past the feet of the beds.
 */
const POSTINGS: readonly StaffPosting[] = [
  {
    role: "nurse",
    worksIn: ["corridor"],
    route: [at(18, 12.8), at(44, 12.8, 3, SOUTH), at(44, 11.2), at(18, 11.2, 3, NORTH)],
    walkingSpeedMps: UNHURRIED_MPS,
    pushes: "medicineCart",
  },
  {
    role: "cleaner",
    worksIn: ["corridor"],
    route: [at(49.6, 12, 4, EAST), at(52.9, 12, 4, WEST)],
    walkingSpeedMps: MOPPING_MPS,
    pushes: "cleaningCart",
  },
  {
    role: "nurse",
    worksIn: ["terapia", "khirurhiia"],
    route: [
      at(22.6, 2.9, 5, NORTH),
      at(23, 7.5),
      at(23, 12),
      at(27, 12),
      at(27, 16.6),
      at(29.3, 20.2, 5, EAST),
      at(27, 16.6),
      at(27, 12),
      at(23, 12),
      at(23, 7.5),
    ],
    walkingSpeedMps: BRISK_MPS,
  },
  atDesk("nurse", "terapia", 18.75, 8.3, EAST),
  atDesk("nurse", "khirurhiia", 28, 23.45, NORTH),
  atDesk("nurse", "reanimatsiia", 46, 23.35, NORTH),
  atDesk("nurse", "kardiolohiia", 30.75, 8.3, EAST),
  {
    role: "doctor",
    worksIn: ["khirurhiia"],
    route: [
      at(25, 16.6, 3, WEST),
      at(25, 19.2, 3, WEST),
      at(25, 21.6, 3, WEST),
      at(26.4, 20.6, 2, EAST),
    ],
    walkingSpeedMps: UNHURRIED_MPS,
  },
  {
    role: "doctor",
    worksIn: ["reanimatsiia"],
    route: [
      at(43, 15.9, 3, WEST),
      at(43, 18.2, 3, WEST),
      at(43, 20.6, 3, WEST),
      at(43, 22.9, 3, WEST),
      at(44.3, 21.6),
      at(49.1, 21.6),
      at(49.1, 20.7, 3, EAST),
      at(49.1, 18.4, 3, EAST),
      at(44.5, 17.6),
    ],
    walkingSpeedMps: UNHURRIED_MPS,
  },
  {
    role: "doctor",
    worksIn: ["kardiolohiia"],
    route: [
      at(32.4, 2.9, 3, NORTH),
      at(34.6, 2.9, 3, NORTH),
      at(37.6, 2.9, 3, NORTH),
      at(35, 6.6, 2, SOUTH),
    ],
    walkingSpeedMps: UNHURRIED_MPS,
  },
  {
    role: "storekeeper",
    worksIn: ["central"],
    route: [
      at(13, 17.35, 6, NORTH),
      at(11.6, 17.35),
      at(11.3, 15.6),
      at(7.7, 15, 4, WEST),
      at(11.3, 15.6),
      at(11.6, 17.35),
    ],
    walkingSpeedMps: UNHURRIED_MPS,
  },
  {
    role: "storekeeper",
    worksIn: ["skhid"],
    route: [at(44.2, 5.5, 4, NORTH), at(44.2, 9, 3, WEST)],
    walkingSpeedMps: UNHURRIED_MPS,
  },
  {
    role: "storekeeper",
    worksIn: ["ramp"],
    route: [at(3, 15.9, 5, WEST), at(4.6, 15.9, 4, SOUTH)],
    walkingSpeedMps: UNHURRIED_MPS,
  },
];

export function staffOnShift(openRooms: ReadonlySet<RoomId>): StaffPosting[] {
  return POSTINGS.filter((posting) => posting.worksIn.every((room) => openRooms.has(room)));
}
