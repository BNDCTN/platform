import * as THREE from "three";
import LowPolyObject, { Placement } from "@/core/lowpoly/LowPolyObject";
import { Part, box, prism } from "@/core/lowpoly/lowPoly";
import { Random, between, seededRandom } from "@/core/seededRandom";
import {
  Ground,
  PLANET_RADIUS_METERS,
  isOverTheHorizon,
  placeOnChart,
  seaDropAt,
} from "@/game/flight/planet";
import type LocalDaylight from "./LocalDaylight";

/**
 * Off the starboard bow, a little over three kilometers out: over the horizon
 * from the deck, in sight from a hundred meters up, and under every target's route.
 */
const CHART = { x: 2900, z: 1700 };
const LAYOUT_SEED = 58;

const ISLAND = {
  shoreRadius: 760,
  levelRadius: 650,
  pavedRadius: 575,
  groundHeight: 6,
  /** The beach runs on under the water this deep, so its lower edge is never seen. */
  shoreDepth: 3,
  sides: 32,
  /** Each side's shore is nearer or farther by up to this share, so the coast is not a circle. */
  shoreRoughness: 0.07,
  /**
   * Rings this far apart: straight facets between them stray from the planet's
   * curve by under a tenth of a meter, so a building never hangs over its ground.
   */
  ringSpacing: 80,
  pavement: 0x9c988f,
  grass: 0x6c9a48,
  sand: 0xd8c690,
};
const NO_BUILDINGS: readonly Building[] = [];
const BEACH_SLOPE = ISLAND.groundHeight / (ISLAND.shoreRadius - ISLAND.levelRadius);
const UNDERWATER_RADIUS = ISLAND.shoreRadius + ISLAND.shoreDepth / BEACH_SLOPE;
const FARTHEST_SHORE_RADIUS = UNDERWATER_RADIUS * (1 + ISLAND.shoreRoughness);
const NO_GROUND = -Infinity;

const BLOCK_PITCH = 100;
const STREET_WIDTH = 16;
/** Blocks are built on as far out as this, which leaves the last street inside the paving. */
const BUILT_RADIUS = 500;
const DOWNTOWN_RADIUS = 170;
const MIDTOWN_RADIUS = 340;

interface Archetype {
  body: readonly Part[];
  windows: readonly Part[];
  footprint: number;
  height: number;
  /** Where in a block its copies stand, as offsets from the block's middle along each street. */
  lots: readonly number[];
  builtShare: number;
  scale: readonly [number, number];
  tallness: readonly [number, number];
}

const WALL = 0xffffff;
const ROOF = 0x6f7378;
const GLASS = 0xffffff;
const WINDOW_BAND_PROUD_OF_WALL_METERS = 0.5;

function windowBands(footprint: number, bandHeight: number, heights: readonly number[]): Part[] {
  const across = footprint + WINDOW_BAND_PROUD_OF_WALL_METERS * 2;
  return heights.map((y) => ({ shape: box(across, bandHeight, across), at: [0, y, 0], color: GLASS }));
}

function evenlySpaced(first: number, step: number, count: number): number[] {
  return Array.from({ length: count }, (_unused, index) => first + step * index);
}

const HOUSE: Archetype = {
  footprint: 15,
  height: 10.6,
  body: [
    { shape: box(15, 10, 15), at: [0, 5, 0], color: WALL },
    { shape: box(15.8, 0.6, 15.8), at: [0, 10.3, 0], color: ROOF },
  ],
  windows: windowBands(15, 1.1, [3.2, 7]),
  lots: [-27, 0, 27],
  builtShare: 0.72,
  scale: [0.85, 1.2],
  tallness: [0.8, 1.5],
};

const OFFICE: Archetype = {
  footprint: 30,
  height: 34,
  body: [
    { shape: box(30, 30, 30), at: [0, 15, 0], color: WALL },
    { shape: box(10, 4, 10), at: [5, 32, -4], color: ROOF },
  ],
  windows: windowBands(30, 1.4, evenlySpaced(4, 4.4, 6)),
  lots: [-19, 19],
  builtShare: 0.85,
  scale: [0.85, 1.1],
  tallness: [0.7, 1.6],
};

const TOWER: Archetype = {
  footprint: 34,
  height: 106,
  body: [
    { shape: box(34, 96, 34), at: [0, 48, 0], color: WALL },
    { shape: box(22, 10, 22), at: [0, 101, 0], color: ROOF },
  ],
  windows: windowBands(34, 1.8, evenlySpaced(6, 5.6, 16)),
  lots: [0],
  builtShare: 0.8,
  scale: [0.9, 1.15],
  tallness: [0.75, 1.2],
};

const MAST_HEIGHT = 150;
const MAST: readonly Part[] = [
  { shape: box(26, 40, 26), at: [0, 20, 0], color: 0xb7c0c9 },
  { shape: prism(6, 5, 96, 0.35), at: [0, 88, 0], color: 0xd9d4c8 },
  { shape: prism(4, 0.9, 14), at: [0, 143, 0], color: ROOF },
];
const MAST_BEACON: readonly Part[] = [{ shape: box(3, 3, 3), at: [0, 137, 0], color: 0xff2a1e }];
/** Colors on the glow material are multiplied up past white, or tone mapping leaves a lamp looking like paint. */
const BEACON_GAIN = 3;

const WALL_TINTS = [0xd9d4c8, 0xc9b79c, 0xb7c0c9, 0xa9a39a, 0xcfa58a, 0xe2dccf];
const WINDOW_LIGHTS = [0xffd9a0, 0xffe7c2, 0xcfe2ff];
const SHARE_OF_BUILDINGS_LIT_BY_NIGHT = 0.7;
const LIT_BRIGHTNESS: readonly [number, number] = [0.45, 1];
const UNLIT_BRIGHTNESS = 0.05;
const WINDOWS = { glassByDay: 0x4f6a85, gainByNight: 2.4 };
const STREETS = { asphaltByDay: 0x3d4044, lampLight: 0xffa24a, gainByNight: 0.7 };
/** Lifted off the paving by this much; the material's depth offset does the rest at a distance. */
const STREET_LIFT = 0.2;

const BLOCK_KEY_STRIDE = 1000;

interface Building {
  x: number;
  z: number;
  halfWidth: number;
  /** Meters above the town's ground. */
  top: number;
}

/**
 * Nothing here is a rigid body: like the hills of `Islets`, the ground and
 * every building are heights that an airplane or a cannon round is tested against.
 *
 * Everything is laid out in the island's own frame - its origin on the sea at
 * the town's middle, y skyward there - and lowered and leaned to follow the
 * planet as it curves away from that frame's flat floor.
 */
export default class City extends LowPolyObject implements Ground {
  private readonly frame = new THREE.Group();
  private readonly worldToFrame = new THREE.Matrix4();
  private readonly inFrame = new THREE.Vector3();
  private readonly shoreScales: number[] = [];
  private readonly buildingsByBlock = new Map<number, Building[]>();

  constructor(
    private readonly daylight: LocalDaylight,
    private readonly eye: THREE.Object3D
  ) {
    super();
  }

  public init(): void {
    const random = seededRandom(LAYOUT_SEED);
    placeOnChart(this.frame, CHART.x, 0, CHART.z);
    this.frame.updateMatrix();
    this.worldToFrame.copy(this.frame.matrix).invert();
    this.daylight.lightForItsOwnPlace(this.paint);

    for (let side = 0; side < ISLAND.sides; side += 1) {
      this.shoreScales.push(1 + between(random, -ISLAND.shoreRoughness, ISLAND.shoreRoughness));
    }
    this.frame.add(
      new THREE.Mesh(this.trackGeometry(this.buildIsland()), this.paint),
      this.buildStreets(),
      ...this.buildBuildings(random),
      ...this.buildMast()
    );
    this.object3d.add(this.frame);
  }

  public update(): void {
    this.frame.visible = !isOverTheHorizon(this.eye.position, this.frame.position, UNDERWATER_RADIUS);
  }

  public clearanceAt(point: THREE.Vector3): number {
    const { x, y, z } = this.inFrame.copy(point).applyMatrix4(this.worldToFrame);
    const ground = this.groundHeightAt(x, z);
    if (ground === NO_GROUND) {
      return Infinity;
    }
    return y + seaDropAt(Math.hypot(x, z)) - ground - this.roofUnder(x, z);
  }

  /** In meters above the town's ground; 0 in the open. */
  private roofUnder(x: number, z: number): number {
    let highest = 0;
    for (const building of this.buildingsByBlock.get(blockKeyAt(x, z)) ?? NO_BUILDINGS) {
      if (isOver(building, x, z)) {
        highest = Math.max(highest, building.top);
      }
    }
    return highest;
  }

  /** Meters above the sea at a point of the island's frame; the same shape `buildIsland` draws. */
  private groundHeightAt(x: number, z: number): number {
    const metersOut = Math.hypot(x, z);
    if (metersOut > FARTHEST_SHORE_RADIUS) {
      return NO_GROUND;
    }
    const fromMiddle = metersOut / this.shoreScaleToward(Math.atan2(z, x));
    return fromMiddle > UNDERWATER_RADIUS ? NO_GROUND : profileAt(fromMiddle);
  }

  private shoreScaleToward(bearingRadians: number): number {
    const turns = bearingRadians / (Math.PI * 2);
    const side = (turns - Math.floor(turns)) * ISLAND.sides;
    const before = Math.floor(side) % ISLAND.sides;
    const after = (before + 1) % ISLAND.sides;
    return THREE.MathUtils.lerp(this.shoreScales[before], this.shoreScales[after], side - Math.floor(side));
  }

  /** Where ground at this place of the frame is drawn: lowered by how far the sea has curved away. */
  private drawnAt(x: number, heightAboveSea: number, z: number): THREE.Vector3 {
    return new THREE.Vector3(x, heightAboveSea - seaDropAt(Math.hypot(x, z)), z);
  }

  private standingAt(x: number, z: number, lift = 0): Pick<Placement, "x" | "y" | "z" | "orientation"> {
    const { y } = this.drawnAt(x, ISLAND.groundHeight + lift, z);
    // upright where it stands, which away from the frame's middle is not the frame's own y
    const skywardThere = new THREE.Vector3(x, PLANET_RADIUS_METERS, z).normalize();
    const orientation = new THREE.Quaternion().setFromUnitVectors(THREE.Object3D.DEFAULT_UP, skywardThere);
    return { x, y, z, orientation };
  }

  private buildIsland(): THREE.BufferGeometry {
    const ringRadii = [
      ...evenlySpaced(0, ISLAND.ringSpacing, Math.floor(ISLAND.pavedRadius / ISLAND.ringSpacing) + 1),
      ISLAND.pavedRadius,
      ISLAND.levelRadius,
      UNDERWATER_RADIUS,
    ];
    const cornerAt = (ring: number, side: number): THREE.Vector3 => {
      const bearing = ((side % ISLAND.sides) / ISLAND.sides) * Math.PI * 2;
      const fromMiddle = ringRadii[ring] * this.shoreScales[side % ISLAND.sides];
      return this.drawnAt(
        Math.cos(bearing) * fromMiddle,
        profileAt(ringRadii[ring]),
        Math.sin(bearing) * fromMiddle
      );
    };

    const positions: number[] = [];
    const colors: number[] = [];
    const paint = new THREE.Color();
    for (let ring = 0; ring + 1 < ringRadii.length; ring += 1) {
      paint.set(groundPaintWithin(ringRadii[ring + 1]));
      for (let side = 0; side < ISLAND.sides; side += 1) {
        const [inner, innerNext] = [cornerAt(ring, side), cornerAt(ring, side + 1)];
        const [outer, outerNext] = [cornerAt(ring + 1, side), cornerAt(ring + 1, side + 1)];
        [inner, outerNext, outer, inner, innerNext, outerNext].forEach((corner) => {
          positions.push(corner.x, corner.y, corner.z);
          colors.push(paint.r, paint.g, paint.b);
        });
      }
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
    geometry.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
    geometry.computeVertexNormals();
    return geometry;
  }

  private buildStreets(): THREE.InstancedMesh {
    const piece: readonly Part[] = [
      { shape: box(BLOCK_PITCH, STREET_LIFT, STREET_WIDTH), at: [0, 0, 0], color: STREETS.lampLight },
    ];
    const blocksOut = Math.ceil(BUILT_RADIUS / BLOCK_PITCH);
    const streetsOut = evenlySpaced(-blocksOut - 0.5, 1, blocksOut * 2 + 2).map((step) => step * BLOCK_PITCH);
    const blocksAlong = evenlySpaced(-blocksOut, 1, blocksOut * 2 + 1).map((step) => step * BLOCK_PITCH);
    const pieces = streetsOut.flatMap((across) =>
      blocksAlong
        .filter((along) => Math.hypot(across, along) < ISLAND.pavedRadius - BLOCK_PITCH / 2)
        .flatMap((along): Placement[] => [
          { ...this.standingAt(along, across, STREET_LIFT) },
          { ...this.standingAt(across, along, STREET_LIFT), turnDegrees: 90 },
        ])
    );
    const lamplit = this.lampMaterial();
    this.daylight.lightLampsForTheirOwnPlace(lamplit, {
      byDay: new THREE.Color(STREETS.asphaltByDay),
      gainByNight: STREETS.gainByNight,
    });
    return this.scatter(piece, pieces, { castsShadows: false, material: lamplit });
  }

  private buildBuildings(random: Random): THREE.InstancedMesh[] {
    const windowLight = this.lampMaterial();
    this.daylight.lightLampsForTheirOwnPlace(windowLight, {
      byDay: new THREE.Color(WINDOWS.glassByDay),
      gainByNight: WINDOWS.gainByNight,
    });

    const copies = new Map<Archetype, Placement[]>([HOUSE, OFFICE, TOWER].map((archetype) => [archetype, []]));
    blockMiddles()
      .filter(({ x, z }) => x !== 0 || z !== 0)
      .forEach(({ x, z }) => {
        const archetype = archetypeFor(Math.hypot(x, z));
        archetype.lots.forEach((alongX) =>
          archetype.lots.forEach((alongZ) => {
            if (random() < archetype.builtShare) {
              copies.get(archetype)?.push(this.raise(archetype, x + alongX, z + alongZ, random));
            }
          })
        );
      });

    return [...copies].flatMap(([archetype, placements]) => [
      this.scatter(archetype.body, placements, { castsShadows: false }),
      this.scatter(
        archetype.windows,
        placements.map((placement) => ({ ...placement, tint: windowTint(random) })),
        { castsShadows: false, material: windowLight }
      ),
    ]);
  }

  private raise(archetype: Archetype, x: number, z: number, random: Random): Placement {
    const scale = between(random, ...archetype.scale);
    const tallness = between(random, ...archetype.tallness);
    this.record({
      x,
      z,
      halfWidth: (archetype.footprint * scale) / 2,
      top: archetype.height * scale * tallness,
    });
    return {
      ...this.standingAt(x, z),
      scale,
      tallness,
      tint: new THREE.Color(WALL_TINTS[Math.floor(random() * WALL_TINTS.length)]),
    };
  }

  private buildMast(): THREE.Object3D[] {
    const standing = this.standingAt(0, 0);
    this.record({ x: 0, z: 0, halfWidth: 13, top: MAST_HEIGHT });
    const beacon = this.scatter(MAST_BEACON, [{ ...standing, tint: new THREE.Color().setScalar(BEACON_GAIN) }], {
      castsShadows: false,
      material: this.glow,
    });
    return [this.scatter(MAST, [standing], { castsShadows: false }), beacon];
  }

  private record(building: Building): void {
    const key = blockKeyAt(building.x, building.z);
    this.buildingsByBlock.set(key, [...(this.buildingsByBlock.get(key) ?? []), building]);
  }

  /**
   * Lamps lie on, or just off, a surface they would otherwise flicker against
   * from a few kilometers away, where the depth buffer can no longer tell half
   * a meter. The offset is in the buffer's own smallest steps, so it holds at
   * any distance.
   */
  private lampMaterial(): THREE.MeshBasicMaterial {
    return this.track(
      new THREE.MeshBasicMaterial({
        vertexColors: true,
        polygonOffset: true,
        polygonOffsetFactor: -2,
        polygonOffsetUnits: -4,
      })
    );
  }
}

function blockMiddles(): Array<{ x: number; z: number }> {
  const blocksOut = Math.floor(BUILT_RADIUS / BLOCK_PITCH);
  const steps = evenlySpaced(-blocksOut, 1, blocksOut * 2 + 1).map((step) => step * BLOCK_PITCH);
  return steps
    .flatMap((x) => steps.map((z) => ({ x, z })))
    .filter(({ x, z }) => Math.hypot(x, z) <= BUILT_RADIUS);
}

function archetypeFor(metersFromMiddle: number): Archetype {
  if (metersFromMiddle < DOWNTOWN_RADIUS) {
    return TOWER;
  }
  return metersFromMiddle < MIDTOWN_RADIUS ? OFFICE : HOUSE;
}

/** The island's height above the sea this far from its middle, on a shore that was not nudged. */
function profileAt(fromMiddle: number): number {
  return Math.min(ISLAND.groundHeight, (ISLAND.shoreRadius - fromMiddle) * BEACH_SLOPE);
}

/** One number per block, so a lookup for every cannon round in flight allocates nothing. */
function blockKeyAt(x: number, z: number): number {
  return Math.round(x / BLOCK_PITCH) * BLOCK_KEY_STRIDE + Math.round(z / BLOCK_PITCH);
}

function isOver(building: Building, x: number, z: number): boolean {
  return Math.abs(x - building.x) < building.halfWidth && Math.abs(z - building.z) < building.halfWidth;
}

function windowTint(random: Random): THREE.Color {
  const light = new THREE.Color(WINDOW_LIGHTS[Math.floor(random() * WINDOW_LIGHTS.length)]);
  const brightness =
    random() < SHARE_OF_BUILDINGS_LIT_BY_NIGHT
      ? between(random, ...LIT_BRIGHTNESS)
      : UNLIT_BRIGHTNESS;
  return light.multiplyScalar(brightness);
}

function groundPaintWithin(ringRadius: number): number {
  if (ringRadius <= ISLAND.pavedRadius) {
    return ISLAND.pavement;
  }
  return ringRadius <= ISLAND.levelRadius ? ISLAND.grass : ISLAND.sand;
}
