import * as THREE from "three";
import LowPolyObject, { Placement } from "@/core/lowpoly/LowPolyObject";
import { Part, ball } from "@/core/lowpoly/lowPoly";
import { Random, between, seededRandom } from "@/core/seededRandom";
import {
  PLANET_CENTER,
  PLANET_RADIUS_METERS,
  anyDirection,
  isOverTheHorizon,
} from "@/game/flight/planet";
import type LocalDaylight from "./LocalDaylight";

const LAYOUT_SEED = 7;
/** Over the whole planet: about one cloud to every seven square kilometers of sea. */
const BANK_COUNT = 44;
const CLOUDS_PER_BANK: readonly [number, number] = [3, 9];
const BANK_RADIUS_METERS = 2200;
/** None overhead of the deck: the climb-out is flown looking for targets, not through cloud. */
const CLEAR_AROUND_CARRIER_METERS = 900;
const CLEAR_OF_CARRIER_COS = Math.cos(CLEAR_AROUND_CARRIER_METERS / PLANET_RADIUS_METERS);
const BASE_ALTITUDE: readonly [number, number] = [650, 1500];
const PUFFS_PER_CLOUD: readonly [number, number] = [4, 8];
const PUFF_RADIUS: readonly [number, number] = [70, 150];
const PUFF_TALLNESS = 0.55;
const SPREAD_IN_RADII = 1.6;
/** The puffs around the middle one are this much smaller than it. */
const OUTER_PUFF_SHARE: readonly [number, number] = [0.5, 0.85];
/** Flat base, lumpy top. */
const PUFF_LIFT_IN_RADII: readonly [number, number] = [-0.15, 0.25];

const PUFF: readonly Part[] = [{ shape: ball(1, 1), at: [0, 0, 0], color: 0xffffff }];
/** Undersides sit in the cloud's own shade; without a little light of their own they go slate gray. */
const SELF_LIGHT = { color: 0xa9bfd6, intensity: 0.5, shareLeftByNight: 0.04 };

/** Each bank is one instanced mesh, so a bank over the horizon is a single test and nothing drawn. */
export default class Clouds extends LowPolyObject {
  private readonly banks: THREE.InstancedMesh[] = [];

  constructor(
    private readonly daylight: LocalDaylight,
    private readonly eye: THREE.Object3D
  ) {
    super();
  }

  public init(): void {
    const random = seededRandom(LAYOUT_SEED);
    const material = this.track(
      new THREE.MeshLambertMaterial({
        vertexColors: true,
        emissive: SELF_LIGHT.color,
        emissiveIntensity: SELF_LIGHT.intensity,
      })
    );
    this.daylight.lightForItsOwnPlace(material, SELF_LIGHT.shareLeftByNight);

    Array.from({ length: BANK_COUNT }, () => bankOfClouds(random))
      .filter((puffs) => puffs.length > 0)
      .forEach((puffs) => {
        const bank = this.scatter(PUFF, puffs, { castsShadows: false, material });
        bank.receiveShadow = false;
        bank.computeBoundingSphere();
        this.banks.push(bank);
        this.object3d.add(bank);
      });
  }

  public update(): void {
    this.banks.forEach((bank) => {
      const bounds = bank.boundingSphere;
      bank.visible = !bounds || !isOverTheHorizon(this.eye.position, bounds.center, bounds.radius);
    });
  }
}

function bankOfClouds(random: Random): Placement[] {
  const overTheBank = new THREE.Quaternion().setFromUnitVectors(
    THREE.Object3D.DEFAULT_UP,
    anyDirection(random, new THREE.Vector3())
  );
  const cloudCount = Math.round(between(random, ...CLOUDS_PER_BANK));
  return Array.from({ length: cloudCount }, () => {
    // spread across the bank as steps east and north of its middle, small enough beside the planet to add as a tilt
    const skyward = new THREE.Vector3(
      between(random, -BANK_RADIUS_METERS, BANK_RADIUS_METERS) / PLANET_RADIUS_METERS,
      1,
      between(random, -BANK_RADIUS_METERS, BANK_RADIUS_METERS) / PLANET_RADIUS_METERS
    )
      .normalize()
      .applyQuaternion(overTheBank);
    return skyward.y > CLEAR_OF_CARRIER_COS ? [] : cloudAt(skyward, random);
  }).flat();
}

function cloudAt(skyward: THREE.Vector3, random: Random): Placement[] {
  const upright = new THREE.Quaternion().setFromUnitVectors(THREE.Object3D.DEFAULT_UP, skyward);
  const middle = skyward
    .clone()
    .multiplyScalar(PLANET_RADIUS_METERS + between(random, ...BASE_ALTITUDE))
    .add(PLANET_CENTER);
  const puffCount = Math.round(between(random, ...PUFFS_PER_CLOUD));

  return Array.from({ length: puffCount }, (_unused, index) => {
    // the first puff is the big one in the middle; the rest shrink and scatter around it
    const radius =
      between(random, ...PUFF_RADIUS) * (index === 0 ? 1 : between(random, ...OUTER_PUFF_SHARE));
    const spread = index === 0 ? 0 : radius * SPREAD_IN_RADII;
    const puff = new THREE.Vector3(
      between(random, -spread, spread),
      between(random, ...PUFF_LIFT_IN_RADII) * radius,
      between(random, -spread, spread)
    )
      .applyQuaternion(upright)
      .add(middle);
    return {
      x: puff.x,
      y: puff.y,
      z: puff.z,
      orientation: upright,
      scale: radius,
      tallness: PUFF_TALLNESS,
      turnDegrees: between(random, 0, 360),
    };
  });
}
