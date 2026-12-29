import * as THREE from "three";
import LowPolyObject, { Placement } from "@/core/lowpoly/LowPolyObject";
import { ARENA, SUN_DIRECTION } from "./constants";
import { Random, between, seededRandom } from "@/core/seededRandom";
import { Part, mergeParts } from "@/core/lowpoly/lowPoly";
import {
  CLOUD,
  GRASS_TUFT,
  MOUNTAIN,
  MUSHROOM,
  PINE,
  ROUND_TREE,
  SUN,
  flower,
} from "@/game/shooter/models/scenery";

interface Spot {
  x: number;
  z: number;
}
type Zone = (random: Random) => Spot;
type Range = readonly [number, number];

interface Scatter {
  parts: readonly Part[];
  count: number;
  zone: Zone;
  scale: Range;
  castsShadows: boolean;
}

/** Clear of the palisade by the widest tree's crown, so nothing pokes through the stakes. */
const FOREST_NEAR_METERS = 53;
const FOREST_FAR_METERS = 130;
/** Nothing grows this close to the stakes, where it would sprout out of the wood. */
const WALL_CLEARANCE_METERS = 1.5;

const PETAL_COLORS = [0xff6fae, 0xffffff, 0xffd23f];
const FLOWERS_PER_COLOR = 80;

const forest = squareRing(FOREST_NEAR_METERS, FOREST_FAR_METERS);
const meadow = squareRing(0, ARENA.halfExtentMeters - WALL_CLEARANCE_METERS);

/**
 * None of this has a body, so it is only what a round may pass through unseen:
 * things outside the walls, and things too small to hide behind.
 */
const SCATTERS: readonly Scatter[] = [
  // a tree's shadow would fall on the ground outside the walls, where nobody stands to see it
  { parts: PINE, count: 130, zone: forest, scale: [1.6, 3], castsShadows: false },
  { parts: ROUND_TREE, count: 45, zone: forest, scale: [1.5, 2.4], castsShadows: false },
  { parts: MUSHROOM, count: 45, zone: meadow, scale: [0.8, 1.8], castsShadows: true },
  { parts: GRASS_TUFT, count: 700, zone: meadow, scale: [0.7, 1.6], castsShadows: false },
  ...PETAL_COLORS.map((petalColor) => ({
    parts: flower(petalColor),
    count: FLOWERS_PER_COLOR,
    zone: meadow,
    scale: [0.8, 1.4] as Range,
    castsShadows: false,
  })),
];

const MOUNTAIN_COUNT = 16;
const MOUNTAIN_DISTANCE_METERS: Range = [330, 400];
const MOUNTAIN_SCALE: Range = [0.8, 1.5];

const CLOUD_COUNT = 16;
const CLOUD_DISTANCE_METERS: Range = [110, 380];
const CLOUD_HEIGHT_METERS: Range = [70, 130];
const CLOUD_SCALE: Range = [1, 2.4];
const CLOUD_DRIFT_DEGREES_PER_SECOND = 0.4;
/**
 * Share of full white a cloud gives off by itself. Lit only by the scene, its
 * underside takes the green bounce off the meadow and it reads as a floating rock.
 */
const CLOUD_SELF_LIGHT = 0.45;

/** Inside the far clip plane, or the disk is never drawn. */
const SUN_DISK_DISTANCE_METERS = 470;

const LAYOUT_SEED = 2026;

export default class Scenery extends LowPolyObject {
  private readonly clouds = new THREE.Group();

  public init(): void {
    const random = seededRandom(LAYOUT_SEED);
    this.object3d.add(
      ...SCATTERS.map((scatter) => this.buildScatter(scatter, random)),
      this.buildMountains(random),
      this.buildClouds(random),
      this.buildSunDisc()
    );
  }

  public update(deltaSeconds: number): void {
    this.clouds.rotation.y += THREE.MathUtils.degToRad(CLOUD_DRIFT_DEGREES_PER_SECOND) * deltaSeconds;
  }

  private buildScatter(scatter: Scatter, random: Random): THREE.InstancedMesh {
    const placements = Array.from({ length: scatter.count }, () => ({
      ...scatter.zone(random),
      turnDegrees: between(random, 0, 360),
      scale: between(random, ...scatter.scale),
    }));
    return this.scatter(scatter.parts, placements, { castsShadows: scatter.castsShadows });
  }

  /** Evenly spaced round the horizon, so the range has no gap to see the edge of the world through. */
  private buildMountains(random: Random): THREE.InstancedMesh {
    const placements = Array.from({ length: MOUNTAIN_COUNT }, (_unused, index) => ({
      ...onCircle(
        ((index + random()) / MOUNTAIN_COUNT) * 360,
        between(random, ...MOUNTAIN_DISTANCE_METERS)
      ),
      turnDegrees: between(random, 0, 360),
      scale: between(random, ...MOUNTAIN_SCALE),
    }));
    return this.scatter(MOUNTAIN, placements, { castsShadows: false });
  }

  private buildClouds(random: Random): THREE.Group {
    const placements: Placement[] = Array.from({ length: CLOUD_COUNT }, () => ({
      ...onCircle(between(random, 0, 360), between(random, ...CLOUD_DISTANCE_METERS)),
      y: between(random, ...CLOUD_HEIGHT_METERS),
      turnDegrees: between(random, 0, 360),
      scale: between(random, ...CLOUD_SCALE),
    }));
    const cloudPaint = this.track(
      new THREE.MeshLambertMaterial({
        vertexColors: true,
        emissive: 0xffffff,
        emissiveIntensity: CLOUD_SELF_LIGHT,
      })
    );
    this.clouds.add(
      this.scatter(CLOUD, placements, { castsShadows: false, material: cloudPaint })
    );
    return this.clouds;
  }

  private buildSunDisc(): THREE.Mesh {
    const disk = new THREE.Mesh(
      this.trackGeometry(mergeParts(SUN)),
      // haze would dim it to the sky's own color at this distance
      this.track(new THREE.MeshBasicMaterial({ vertexColors: true, fog: false }))
    );
    disk.position.copy(SUN_DIRECTION).multiplyScalar(SUN_DISK_DISTANCE_METERS);
    return disk;
  }
}

/** Anywhere within `halfExtentMeters` of the center on both axes, except the square of `clearHalfExtentMeters`. */
function squareRing(clearHalfExtentMeters: number, halfExtentMeters: number): Zone {
  return (random) => {
    let spot: Spot;
    do {
      spot = {
        x: between(random, -halfExtentMeters, halfExtentMeters),
        z: between(random, -halfExtentMeters, halfExtentMeters),
      };
    } while (Math.max(Math.abs(spot.x), Math.abs(spot.z)) < clearHalfExtentMeters);
    return spot;
  };
}

function onCircle(bearingDegrees: number, radiusMeters: number): Spot {
  const bearing = THREE.MathUtils.degToRad(bearingDegrees);
  return { x: Math.sin(bearing) * radiusMeters, z: Math.cos(bearing) * radiusMeters };
}
