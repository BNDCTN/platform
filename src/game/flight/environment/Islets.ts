import * as THREE from "three";
import LowPolyObject, { Placement } from "@/core/lowpoly/LowPolyObject";
import { Part, cone, prism } from "@/core/lowpoly/lowPoly";
import { Random, between, seededRandom } from "@/core/seededRandom";
import { Ground, isOverTheHorizon, placeOnChart, seaDropAt } from "@/game/flight/planet";
import type LocalDaylight from "./LocalDaylight";

/** A hill: a smooth dome this wide and this tall, in meters from the islet's center. */
interface Peak {
  x: number;
  z: number;
  radius: number;
  height: number;
}

interface IsletDesign {
  chartX: number;
  chartZ: number;
  /** Half the side of the square the terrain grid covers. */
  halfSize: number;
  peaks: readonly Peak[];
  treeCount: number;
}

const BIG_ISLAND: Omit<IsletDesign, "chartX" | "chartZ"> = {
  halfSize: 800,
  treeCount: 150,
  peaks: [
    { x: 0, z: 0, radius: 620, height: 250 },
    { x: -300, z: 200, radius: 420, height: 150 },
    { x: 330, z: -260, radius: 380, height: 120 },
    { x: 120, z: 420, radius: 300, height: 70 },
  ],
};
const MIDDLE_ISLAND: Omit<IsletDesign, "chartX" | "chartZ"> = {
  halfSize: 600,
  treeCount: 110,
  peaks: [
    { x: 0, z: 0, radius: 460, height: 150 },
    { x: 250, z: -180, radius: 330, height: 90 },
    { x: -220, z: 230, radius: 300, height: 60 },
  ],
};
const SMALL_ISLAND: Omit<IsletDesign, "chartX" | "chartZ"> = {
  halfSize: 480,
  treeCount: 70,
  peaks: [
    { x: 0, z: 0, radius: 400, height: 95 },
    { x: -200, z: -120, radius: 260, height: 55 },
  ],
};

/**
 * The first is near enough for its hills to stand over the horizon from the
 * deck, which is under a kilometer away at that height; it and the next two
 * are clear of every target's route and of the takeoff path. The rest are
 * landfalls around the planet, none nearer its far point than 7 km - the chart
 * has no bearings there.
 */
const ISLETS: readonly IsletDesign[] = [
  { chartX: 1900, chartZ: -1500, ...BIG_ISLAND },
  { chartX: -2500, chartZ: 1600, ...MIDDLE_ISLAND },
  { chartX: 800, chartZ: 2700, ...SMALL_ISLAND },
  { chartX: 9800, chartZ: 5200, ...MIDDLE_ISLAND },
  { chartX: 15500, chartZ: -6400, ...BIG_ISLAND },
  { chartX: 23500, chartZ: 3000, ...SMALL_ISLAND },
  { chartX: 3000, chartZ: -14500, ...BIG_ISLAND },
  { chartX: -9000, chartZ: -9500, ...SMALL_ISLAND },
  { chartX: -17000, chartZ: -2500, ...MIDDLE_ISLAND },
  { chartX: -24000, chartZ: 9000, ...BIG_ISLAND },
  { chartX: -6500, chartZ: 12500, ...MIDDLE_ISLAND },
  { chartX: 6000, chartZ: 21000, ...SMALL_ISLAND },
  { chartX: -4000, chartZ: -26000, ...MIDDLE_ISLAND },
];

const LAYOUT_SEED = 21;
/** Coarse on purpose: these are the facets the islands are made of. */
const CELL_METERS = 40;
/** The domes are sunk this far, so the shore is a slope entering the water and not a flat rim. */
const SHORE_DROP_METERS = 4;
/** Each grid point is nudged by up to this share of its height, which breaks the domes into crags. */
const ROUGHNESS = 0.16;
const NO_GROUND = -Infinity;

const GROUND = {
  sand: 0xd8c690,
  grass: 0x6c9a48,
  forest: 0x4d7a3a,
  rock: 0x8c867a,
  beachTopMeters: 5,
  /** A face whose normal points up less than this share is too steep to hold soil: bare rock. */
  rockBelowLevelness: 0.8,
  /** Near-level ground is open meadow; between the two, forest. */
  meadowAboveLevelness: 0.93,
};

const TREE: readonly Part[] = [
  { shape: prism(5, 0.6, 4), at: [0, 2, 0], color: 0x6b4a2e },
  { shape: cone(6, 4.2, 9), at: [0, 8, 0], color: 0x2f5d33 },
  { shape: cone(6, 3, 7), at: [0, 13, 0], color: 0x3a6f3c },
];
const TREE_SCALE: readonly [number, number] = [1.4, 2.6];
const TREES_GROW_BETWEEN_METERS: readonly [number, number] = [8, 110];

/**
 * One islet's ground as a square grid of heights above the sea, in a frame of
 * its own: the origin on the sea at the islet's center, y skyward there. The
 * sea curves away under that frame's flat floor, and the ground follows it down.
 */
class Terrain {
  public readonly frame = new THREE.Group();
  /** Nothing of the islet is farther than this from its frame's origin. */
  public readonly reachMeters: number;

  private readonly heights: Float32Array;
  private readonly cellsPerSide: number;
  private readonly worldToFrame = new THREE.Matrix4();
  private readonly inFrame = new THREE.Vector3();

  constructor(
    public readonly design: IsletDesign,
    random: Random
  ) {
    this.reachMeters = design.halfSize * Math.SQRT2;
    placeOnChart(this.frame, design.chartX, 0, design.chartZ);
    this.frame.updateMatrix();
    this.worldToFrame.copy(this.frame.matrix).invert();

    this.cellsPerSide = Math.ceil((design.halfSize * 2) / CELL_METERS);
    const pointsPerSide = this.cellsPerSide + 1;
    this.heights = new Float32Array(pointsPerSide * pointsPerSide);
    for (let row = 0; row < pointsPerSide; row += 1) {
      for (let column = 0; column < pointsPerSide; column += 1) {
        const smooth = this.domesAt(column * CELL_METERS - design.halfSize, row * CELL_METERS - design.halfSize);
        const crag = smooth > 0 ? smooth * ROUGHNESS * between(random, -1, 1) : 0;
        this.heights[row * pointsPerSide + column] = smooth + crag - SHORE_DROP_METERS;
      }
    }
  }

  /** Meters above the sea at a point of the islet's own frame, read off the same triangles that are drawn. */
  public heightAt(x: number, z: number): number {
    const column = (x + this.design.halfSize) / CELL_METERS;
    const row = (z + this.design.halfSize) / CELL_METERS;
    if (column < 0 || row < 0 || column >= this.cellsPerSide || row >= this.cellsPerSide) {
      return NO_GROUND;
    }
    const wholeColumn = Math.floor(column);
    const wholeRow = Math.floor(row);
    const alongX = column - wholeColumn;
    const alongZ = row - wholeRow;
    const near = this.heightOfPoint(wholeColumn, wholeRow);
    const far = this.heightOfPoint(wholeColumn + 1, wholeRow + 1);
    // each cell is split along the diagonal from its near corner to its far one
    if (alongX > alongZ) {
      const side = this.heightOfPoint(wholeColumn + 1, wholeRow);
      return near + (side - near) * alongX + (far - side) * alongZ;
    }
    const side = this.heightOfPoint(wholeColumn, wholeRow + 1);
    return near + (side - near) * alongZ + (far - side) * alongX;
  }

  public clearanceAt(worldPoint: THREE.Vector3): number {
    const { x, y, z } = this.inFrame.copy(worldPoint).applyMatrix4(this.worldToFrame);
    const ground = this.heightAt(x, z);
    return ground === NO_GROUND ? Infinity : y + seaDropAt(Math.hypot(x, z)) - ground;
  }

  public drawnAt(x: number, height: number, z: number): THREE.Vector3 {
    return new THREE.Vector3(x, height - seaDropAt(Math.hypot(x, z)), z);
  }

  /** Two triangles per cell that reaches above the water, as corner triples with their heights above the sea. */
  public triangles(): Array<{ corners: THREE.Vector3[]; height: number }> {
    const triangles: Array<{ corners: THREE.Vector3[]; height: number }> = [];
    for (let row = 0; row < this.cellsPerSide; row += 1) {
      for (let column = 0; column < this.cellsPerSide; column += 1) {
        const [near, alongX, alongZ, far] = [
          [column, row],
          [column + 1, row],
          [column, row + 1],
          [column + 1, row + 1],
        ].map(([cornerColumn, cornerRow]) => this.corner(cornerColumn, cornerRow));
        if (Math.max(near.height, alongX.height, alongZ.height, far.height) <= 0) {
          continue;
        }
        [
          [near, far, alongX],
          [near, alongZ, far],
        ].forEach((triangle) =>
          triangles.push({
            corners: triangle.map((corner) => corner.drawn),
            height: triangle.reduce((sum, corner) => sum + corner.height, 0) / triangle.length,
          })
        );
      }
    }
    return triangles;
  }

  private domesAt(x: number, z: number): number {
    return this.design.peaks.reduce((highest, peak) => {
      const inward = 1 - Math.hypot(x - peak.x, z - peak.z) / peak.radius;
      return Math.max(highest, peak.height * THREE.MathUtils.smoothstep(inward, 0, 1));
    }, 0);
  }

  private heightOfPoint(column: number, row: number): number {
    return this.heights[row * (this.cellsPerSide + 1) + column];
  }

  private corner(column: number, row: number): { drawn: THREE.Vector3; height: number } {
    const height = this.heightOfPoint(column, row);
    const x = column * CELL_METERS - this.design.halfSize;
    const z = row * CELL_METERS - this.design.halfSize;
    return { drawn: this.drawnAt(x, height, z), height };
  }
}

/**
 * Islands around the planet. They have no rigid bodies: the ground is a height
 * that anything can ask for, and an airplane or a cannon round below it has
 * hit the island. That keeps thousands of triangles out of the physics world
 * and still matches the drawn hillside exactly.
 */
export default class Islets extends LowPolyObject implements Ground {
  private readonly terrains: Terrain[] = [];

  constructor(
    private readonly daylight: LocalDaylight,
    private readonly eye: THREE.Object3D
  ) {
    super();
  }

  public init(): void {
    this.daylight.lightForItsOwnPlace(this.paint);
    const random = seededRandom(LAYOUT_SEED);
    ISLETS.forEach((design) => {
      const terrain = new Terrain(design, random);
      const ground = new THREE.Mesh(this.trackGeometry(buildGround(terrain)), this.paint);
      terrain.frame.add(ground, this.scatter(TREE, plantTrees(terrain, random), { castsShadows: false }));
      this.object3d.add(terrain.frame);
      this.terrains.push(terrain);
    });
  }

  public update(): void {
    this.terrains.forEach((terrain) => {
      terrain.frame.visible = !isOverTheHorizon(
        this.eye.position,
        terrain.frame.position,
        terrain.reachMeters
      );
    });
  }

  public clearanceAt(point: THREE.Vector3): number {
    return this.terrains.reduce(
      (least, terrain) => Math.min(least, terrain.clearanceAt(point)),
      Infinity
    );
  }
}

function buildGround(terrain: Terrain): THREE.BufferGeometry {
  const positions: number[] = [];
  const colors: number[] = [];
  const paint = new THREE.Color();
  const facing = new THREE.Triangle();
  const normal = new THREE.Vector3();

  terrain.triangles().forEach(({ corners, height }) => {
    facing.set(corners[0], corners[1], corners[2]).getNormal(normal);
    paint.set(groundPaint(height, normal.y));
    corners.forEach((corner) => {
      positions.push(corner.x, corner.y, corner.z);
      colors.push(paint.r, paint.g, paint.b);
    });
  });

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
  geometry.computeVertexNormals();
  return geometry;
}

function plantTrees(terrain: Terrain, random: Random): Placement[] {
  const [lowest, highest] = TREES_GROW_BETWEEN_METERS;
  const { halfSize, treeCount } = terrain.design;
  const trees: Placement[] = [];
  // a bounded number of tries: a seed that keeps landing in the sea must not hang the load
  for (let attempt = 0; attempt < treeCount * 12 && trees.length < treeCount; attempt += 1) {
    const x = between(random, -halfSize, halfSize);
    const z = between(random, -halfSize, halfSize);
    const height = terrain.heightAt(x, z);
    if (height > lowest && height < highest) {
      const { y } = terrain.drawnAt(x, height, z);
      trees.push({ x, y, z, scale: between(random, ...TREE_SCALE), turnDegrees: between(random, 0, 360) });
    }
  }
  return trees;
}

function groundPaint(height: number, levelness: number): number {
  if (height < GROUND.beachTopMeters) {
    return GROUND.sand;
  }
  if (levelness < GROUND.rockBelowLevelness) {
    return GROUND.rock;
  }
  return levelness > GROUND.meadowAboveLevelness ? GROUND.grass : GROUND.forest;
}
