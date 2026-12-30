import * as THREE from "three";
import { Random, between } from "@/core/seededRandom";

/**
 * Small enough that the horizon bends and a lap at cruise takes six minutes;
 * large enough that the sea falls away under the carrier's ends by less than a
 * meter, so everything on the deck can go on treating the world as flat.
 */
export const PLANET_RADIUS_METERS = 12000;
/** The carrier floats on top of the planet: the sea is at y = 0 at the world's origin and +y is skyward there. */
export const PLANET_CENTER = new THREE.Vector3(0, -PLANET_RADIUS_METERS, 0);

const WORLD_UP = new THREE.Vector3(0, 1, 0);

/** Ground that is not a rigid body: something to be above. */
export interface Ground {
  /** Meters of air under the point; Infinity over open sea, negative inside the ground. */
  clearanceAt(point: THREE.Vector3): number;
}

export function skywardAt(point: THREE.Vector3, target: THREE.Vector3): THREE.Vector3 {
  return target.copy(point).sub(PLANET_CENTER).normalize();
}

export function altitudeOf(point: THREE.Vector3): number {
  return point.distanceTo(PLANET_CENTER) - PLANET_RADIUS_METERS;
}

export function groundsTogether(grounds: readonly Ground[]): Ground {
  return {
    clearanceAt: (point) => {
      let leastClearance = Infinity;
      for (const ground of grounds) {
        leastClearance = Math.min(leastClearance, ground.clearanceAt(point));
      }
      return leastClearance;
    },
  };
}

/** How far the sea has fallen below a flat floor laid on it, this many meters out from where the floor touches. */
export function seaDropAt(metersOut: number): number {
  return PLANET_RADIUS_METERS - Math.sqrt(PLANET_RADIUS_METERS ** 2 - metersOut ** 2);
}

export function seaUnder(point: THREE.Vector3, target: THREE.Vector3): THREE.Vector3 {
  return skywardAt(point, target).multiplyScalar(PLANET_RADIUS_METERS).add(PLANET_CENTER);
}

/**
 * Whether the planet itself hides a ball of this radius around `center` from
 * the eye. Frustum culling cannot know that, and on a planet this small most of
 * what lies ahead is over the horizon.
 */
export function isOverTheHorizon(
  eye: THREE.Vector3,
  center: THREE.Vector3,
  radiusMeters: number
): boolean {
  const eyeFromCenter = scratchFromCenter.subVectors(eye, PLANET_CENTER);
  const ballFromCenter = scratchSkyward.subVectors(center, PLANET_CENTER);
  // how far round the planet each sees before the sea's edge, as an angle at the planet's center
  const eyeSeesRound = Math.acos(Math.min(1, PLANET_RADIUS_METERS / eyeFromCenter.length()));
  const ballSeesRound = Math.acos(
    Math.min(1, PLANET_RADIUS_METERS / (ballFromCenter.length() + radiusMeters))
  );
  const ballSpans = radiusMeters / PLANET_RADIUS_METERS;
  return eyeFromCenter.angleTo(ballFromCenter) > eyeSeesRound + ballSeesRound + ballSpans;
}

export function anyDirection(random: Random, target: THREE.Vector3): THREE.Vector3 {
  // even over a sphere: an even height and an even bearing
  const height = between(random, -1, 1);
  const bearing = between(random, 0, Math.PI * 2);
  const outward = Math.sqrt(1 - height * height);
  return target.set(Math.cos(bearing) * outward, height, Math.sin(bearing) * outward);
}

/**
 * The chart everything is placed by: meters from the carrier measured along
 * the sea, x off its bow and z to starboard, and an altitude. Beside the
 * carrier that is the world's own x, y and z; farther out the chart wraps
 * around the planet and the world's axes no longer mean anything.
 */
export function fromChart(
  x: number,
  altitude: number,
  z: number,
  target: THREE.Vector3
): THREE.Vector3 {
  const alongTheSea = Math.hypot(x, z);
  const arc = alongTheSea / PLANET_RADIUS_METERS;
  // sin(arc) / alongTheSea tends to 1 / radius at the carrier itself
  const sideways = alongTheSea > 0 ? Math.sin(arc) / alongTheSea : 1 / PLANET_RADIUS_METERS;
  const fromCenter = PLANET_RADIUS_METERS + altitude;
  return target
    .set(x * sideways * fromCenter, Math.cos(arc) * fromCenter, z * sideways * fromCenter)
    .add(PLANET_CENTER);
}

/** The shortest turn from the carrier's skyward to the point's, which keeps chart headings meaning what they mean at the carrier. */
export function chartFrameAt(point: THREE.Vector3, target: THREE.Quaternion): THREE.Quaternion {
  return target.setFromUnitVectors(WORLD_UP, skywardAt(point, scratchSkyward));
}

export function placeOnChart(
  object3d: THREE.Object3D,
  x: number,
  altitude: number,
  z: number,
  headingRadians = 0
): void {
  fromChart(x, altitude, z, object3d.position);
  chartFrameAt(object3d.position, object3d.quaternion);
  object3d.quaternion.multiply(scratchTurn.setFromAxisAngle(WORLD_UP, headingRadians));
}

const scratchSkyward = new THREE.Vector3();
const scratchFromCenter = new THREE.Vector3();
const scratchTurn = new THREE.Quaternion();
