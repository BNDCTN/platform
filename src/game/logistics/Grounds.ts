import * as THREE from "three";
import type { Placement } from "@/core/lowpoly/LowPolyObject";
import { Part, box } from "@/core/lowpoly/lowPoly";
import { Random, between, seededRandom } from "@/core/seededRandom";
import {
  BOLLARD,
  BUSH,
  CAR,
  CONIFER,
  ENTRANCE_CANOPY,
  ENTRANCE_PORCH,
  FLOWER_BED,
  GARDEN_BENCH,
  LAMP_POST,
  ROUND_TREE,
  SMALL_TREE,
  TRANSPORT_VAN,
} from "@/game/logistics/models/grounds";
import type FloorClock from "./FloorClock";
import InstancedScenery from "./InstancedScenery";
import { ENTRANCES, Entrance, Rect, contains } from "./layout";
import { Finish, Patch, finishTexture, patchGeometry } from "./surfaces";

/**
 * The camera looks from the south at 55 degrees, so anything tall hides the
 * ground for 0.7 of its height to the north of it. That is why only small
 * trees stand in the courtyards, and the big ones keep well south of the
 * southern rooms.
 */
const LAWN_COLOR = 0x9cc47c;
const ASPHALT_COLOR = 0x8d959c;
const PAVING_COLOR = 0xdcd6c8;
const ROAD_PAINT = 0xf2f4f6;

/** Each a little under the one laid on it, and all of them under the rooms' floor at 0. */
const LAWN_Y = -0.03;
const ASPHALT_Y = -0.02;
const PAVING_Y = -0.015;

const rect = (minX: number, maxX: number, minZ: number, maxZ: number): Rect => ({
  minX,
  maxX,
  minZ,
  maxZ,
});

const CAR_PARK = rect(-11, 15.2, -8, 3.6);
const YARD = rect(-13, 0, 3.6, 19.5);
const WEST_ROAD = rect(-83, -13, 8.2, 15.8);
const APRON = rect(54.2, 66, 7, 17);
const EAST_ROAD = rect(66, 137, 9, 15);

const GROUND: ReadonlyArray<{ finish: Finish; patches: readonly Patch[] }> = [
  { finish: "grass", patches: [{ rect: rect(-83, 137, -68, 92), color: LAWN_COLOR, y: LAWN_Y }] },
  {
    finish: "asphalt",
    patches: [CAR_PARK, YARD, WEST_ROAD, APRON, EAST_ROAD].map((patch) => ({
      rect: patch,
      color: ASPHALT_COLOR,
      y: ASPHALT_Y,
    })),
  },
  {
    finish: "paving",
    patches: [
      rect(34.6, 37.4, 14.2, 25.4),
      rect(16, 60, 25.4, 27.4),
      rect(16.5, 54, -3.2, -1.6),
    ].map((patch) => ({ rect: patch, color: PAVING_COLOR, y: PAVING_Y })),
  },
];

const PAINT_HEIGHT_METERS = 0.012;
const PAINT_Y = ASPHALT_Y + PAINT_HEIGHT_METERS / 2;
const LINE_WIDTH_METERS = 0.1;

const lineAlongX = (fromX: number, toX: number, z: number): Part => ({
  shape: box(toX - fromX, PAINT_HEIGHT_METERS, LINE_WIDTH_METERS),
  at: [(fromX + toX) / 2, PAINT_Y, z],
  color: ROAD_PAINT,
});
const lineAlongZ = (x: number, fromZ: number, toZ: number): Part => ({
  shape: box(LINE_WIDTH_METERS, PAINT_HEIGHT_METERS, toZ - fromZ),
  at: [x, PAINT_Y, (fromZ + toZ) / 2],
  color: ROAD_PAINT,
});

const BAY = { widthMeters: 2.8, firstLineX: -10, count: 9, northZ: -1.4, southZ: 3.4 };
const OCCUPIED_BAYS = [0, 1, 3, 4, 6, 8];
const CAR_COLORS = [0xf2f4f6, 0x8fa3b5, 0x3f5c7a, 0xb9c0c7, 0x5a6672, 0x7d9bb8];
const PARKED_CROOKED_BY_DEGREES = 3;

const ROAD_DASH = { lengthMeters: 2, everyMeters: 5, fromX: -80, toX: -16, z: 12 };

const ROAD_PAINT_LINES: readonly Part[] = [
  ...Array.from({ length: BAY.count + 1 }, (_unused, line) =>
    lineAlongZ(BAY.firstLineX + line * BAY.widthMeters, BAY.northZ, BAY.southZ)
  ),
  // where the supplier's truck stands against the ramp
  lineAlongX(-7, -0.3, 10.5),
  lineAlongX(-7, -0.3, 13.5),
  lineAlongZ(-7, 10.5, 13.5),
  ...Array.from(
    { length: Math.floor((ROAD_DASH.toX - ROAD_DASH.fromX) / ROAD_DASH.everyMeters) },
    (_unused, dash) => {
      const fromX = ROAD_DASH.fromX + dash * ROAD_DASH.everyMeters;
      return lineAlongX(fromX, fromX + ROAD_DASH.lengthMeters, ROAD_DASH.z);
    }
  ),
  lineAlongX(55.5, 62.5, 8.8),
  lineAlongX(55.5, 62.5, 12.2),
];

const spot = (x: number, z: number, turnDegrees = 0): Placement => ({ x, z, turnDegrees });

const SMALL_TREES: readonly Placement[] = [
  spot(33.4, 19.5),
  spot(38.6, 21.5),
  spot(33.5, 24.3),
  spot(18.4, 19.6),
  spot(4, 22.5),
  spot(11, 23.2),
  spot(46, 1),
  spot(57, 21),
  spot(56.5, 3),
];

const HEDGE_BETWEEN_CAR_PARK_AND_STORE = Array.from({ length: 10 }, (_unused, bush) =>
  spot(1 + bush * 1.55, 4.75)
);
const BUSHES: readonly Placement[] = [
  ...HEDGE_BETWEEN_CAR_PARK_AND_STORE,
  ...[2, 4.8, 7.6].map((z) => spot(29, z)),
  ...[2.2, 5, 7.8].map((z) => spot(41, z)),
  ...[17.2, 19, 20.8].map((x) => spot(x, 15.1)),
  spot(32.9, 15.2),
  spot(33.2, 16.6),
  spot(39.1, 15.3),
  spot(38.9, 17),
  ...[1.5, 3.2, 7, 9, 13, 15].map((x) => spot(x, 19.5)),
  ...[43.2, 44.8, 49.2, 50.8].map((x) => spot(x, 2.7)),
  spot(55.2, 5.6),
  spot(55.3, 18.4),
];

const FLOWER_BEDS: readonly Placement[] = [
  spot(33.6, 21.8),
  spot(38.5, 18.9),
  spot(7.5, 22),
  spot(20, 22.5),
];

const SOUTH = 0;
const EAST = 90;
const NORTH = 180;
const WEST = 270;

const BENCHES: readonly Placement[] = [
  spot(34.2, 17.6, EAST),
  spot(37.8, 22.6, WEST),
  spot(24, 27.9, NORTH),
  spot(48, 27.9, NORTH),
];

/** Each lamp's arm reaches the way it is turned, out over what it lights. */
const LAMP_POSTS: readonly Placement[] = [
  spot(-6, 20.2, NORTH),
  spot(-9, -8.6, SOUTH),
  spot(2, -8.6, SOUTH),
  ...[-25, -45, -65].map((x) => spot(x, 7.4, SOUTH)),
  ...[20, 36, 52].map((x) => spot(x, 28.2, NORTH)),
  spot(26, -4, SOUTH),
  spot(46, -4, SOUTH),
  spot(66.6, 12, WEST),
];

const BOLLARDS: readonly Placement[] = [
  spot(-0.5, 6.4),
  spot(-0.5, 17.6),
  spot(54.6, 7.4),
  spot(54.6, 16.6),
];

/** Backed up to the entrance on the apron, its rear doors toward the canopy. */
const TRANSPORT_VAN_PARKED = spot(59, 10.5, EAST);

const porchAt = ({ x, z, facesDegrees }: Entrance): Placement => ({
  x,
  z,
  turnDegrees: facesDegrees,
});

/** Where the scattered trees must not land: the building with its near gardens, and everything paved. */
const NO_TREES: readonly Rect[] = [
  rect(-3, 57, -7.5, 31),
  rect(-13, 17, -10.5, 5),
  rect(-83, 2, 1.5, 22),
  rect(52, 137, 4.5, 19.5),
];
const WOODED = rect(-50, 105, -40, 62);

interface Scatter {
  parts: readonly Part[];
  count: number;
  scale: readonly [number, number];
  castsShadows: boolean;
}

const WOODS: readonly Scatter[] = [
  { parts: ROUND_TREE, count: 70, scale: [1, 1.5], castsShadows: true },
  { parts: CONIFER, count: 40, scale: [1, 1.5], castsShadows: true },
  { parts: BUSH, count: 60, scale: [0.9, 1.6], castsShadows: false },
];

/** The van's light bar turns over about once a second. */
const BEACON_PULSES_PER_SECOND = 0.9;
const BEACON_DIMMEST = 0.45;

const LAYOUT_SEED = 314;

/** Everything outside the walls. None of it has a body: nothing in a shift can get out there. */
export default class Grounds extends InstancedScenery {
  private beaconSeconds = 0;

  constructor(private readonly clock: FloorClock) {
    super();
  }

  public init(): void {
    const random = seededRandom(LAYOUT_SEED);
    const roadPaint = this.assemble(ROAD_PAINT_LINES, { castsShadows: false }).root;
    roadPaint.traverse((line) => {
      line.receiveShadow = true;
    });

    this.object3d.add(
      ...GROUND.map(({ finish, patches }) => this.laid(finish, patches)),
      roadPaint,
      ...WOODS.flatMap((scatter) =>
        this.copiesOf(scatter.parts, scattered(scatter, random), scatter.castsShadows)
      ),
      ...this.copiesOf(SMALL_TREE, turnedAtRandom(SMALL_TREES, random), true),
      ...this.copiesOf(BUSH, turnedAtRandom(BUSHES, random), false),
      ...this.copiesOf(FLOWER_BED, turnedAtRandom(FLOWER_BEDS, random), false),
      ...this.copiesOf(GARDEN_BENCH, BENCHES, false),
      ...this.copiesOf(LAMP_POST, LAMP_POSTS, false),
      ...this.copiesOf(BOLLARD, BOLLARDS, false),
      ...this.copiesOf(CAR, parkedCars(random), true),
      ...this.copiesOf(TRANSPORT_VAN, [TRANSPORT_VAN_PARKED], true),
      ...this.copiesOf(ENTRANCE_PORCH, ENTRANCES.map(porchAt), false),
      ...this.copiesOf(
        ENTRANCE_CANOPY,
        ENTRANCES.filter((entrance) => entrance.hasCanopy).map(porchAt),
        true
      )
    );
  }

  public update(deltaSeconds: number): void {
    if (this.clock.isStopped) {
      return;
    }
    this.beaconSeconds += deltaSeconds;
    const pulse = 0.5 + 0.5 * Math.sin(this.beaconSeconds * BEACON_PULSES_PER_SECOND * Math.PI * 2);
    this.glow.color.setScalar(BEACON_DIMMEST + (1 - BEACON_DIMMEST) * pulse);
  }

  private laid(finish: Finish, patches: readonly Patch[]): THREE.Mesh {
    const ground = new THREE.Mesh(
      this.trackGeometry(patchGeometry(patches, finish)),
      this.track(
        new THREE.MeshLambertMaterial({
          map: this.trackTexture(finishTexture(finish)),
          vertexColors: true,
        })
      )
    );
    ground.receiveShadow = true;
    return ground;
  }
}

function scattered(scatter: Scatter, random: Random): Placement[] {
  return Array.from({ length: scatter.count }, () => ({
    ...clearSpot(random),
    turnDegrees: between(random, 0, 360),
    scale: between(random, ...scatter.scale),
  }));
}

function clearSpot(random: Random): { x: number; z: number } {
  let candidate: { x: number; z: number };
  do {
    candidate = {
      x: between(random, WOODED.minX, WOODED.maxX),
      z: between(random, WOODED.minZ, WOODED.maxZ),
    };
  } while (NO_TREES.some((keptClear) => contains(keptClear, candidate)));
  return candidate;
}

function turnedAtRandom(spots: readonly Placement[], random: Random): Placement[] {
  return spots.map((placement) => ({
    ...placement,
    turnDegrees: between(random, 0, 360),
    scale: between(random, 0.85, 1.15),
  }));
}

function parkedCars(random: Random): Placement[] {
  return OCCUPIED_BAYS.map((bay, car) => ({
    x: BAY.firstLineX + (bay + 0.5) * BAY.widthMeters,
    z: (BAY.northZ + BAY.southZ) / 2,
    turnDegrees: between(random, -PARKED_CROOKED_BY_DEGREES, PARKED_CROOKED_BY_DEGREES),
    tint: new THREE.Color(CAR_COLORS[car % CAR_COLORS.length]),
  }));
}
