import * as THREE from "three";
import { ActionBindings, MouseButtons } from "@/core/systems/InputSystem";

export const SHOOTER_GRAVITY_Y = -9.81;
export const CAMERA_NEAR = 0.1;
export const CAMERA_FAR = 600;

export const ARENA = {
  halfExtentMetres: 45,
  wallHeightMetres: 7,
  wallThicknessMetres: 1,
  floorThicknessMetres: 1,
};

/** Toward the sun. The light and the disc drawn in the sky both hang along it. */
export const SUN_DIRECTION = new THREE.Vector3(40, 60, 30).normalize();

export const PROJECTILE = {
  radiusMetres: 0.14,
  massKg: 0.08,
  /**
   * Fast enough that the drop over the arena stays inside a target - at half
   * this it lands short - and slow enough to stay in CCD's comfort zone: a step
   * covers 2.3 m against a critter 0.8 m deep at its thinnest, which Bullet
   * still sweeps through correctly.
   */
  muzzleSpeedMps: 140,
  /** Long enough to cross the arena and miss, short enough that the pool recovers. */
  lifetimeSeconds: 3,
  poolSize: 40,
  secondsBetweenShots: 0.14,
  damage: 1,
  /** A pellet this small clears its own width in one step well before muzzle speed. */
  continuousCollision: { motionThreshold: 0.1, sphereRadius: 0.07 },
};

export const TARGET = {
  /** What every critter is modelled to: about this tall, wide and deep. */
  sizeMetres: 1.6,
  massKg: 14,
  hitPoints: 2,
  ranks: 3,
  columns: 5,
  spacingMetres: 5.5,
  /** Front rank sits this far down the arena from the player's start. */
  frontRankZ: -6,
  rankDepthMetres: 9,
  /** Each rank is offset sideways so the ones behind stay visible between them. */
  rankStaggerMetres: 2.75,
};

export const PLAYER = {
  /** Where the feet start. */
  start: new THREE.Vector3(0, 0, 32),
  /** An adult's shoulders, eyes and weight. */
  widthMetres: 0.5,
  heightMetres: 1.8,
  eyeHeightMetres: 1.7,
  massKg: 80,
  /** A flat-out run for someone who is not a sprinter. */
  runSpeedMps: 6,
  /**
   * Several times what legs really manage (about 5 m/s2). Honest acceleration
   * reads as running on ice when there is no body to feel leaning into it.
   */
  accelerationMps2: 40,
  /**
   * How far a jump lifts the feet. A real standing jump manages about 0.45 m
   * and would mount nothing here; this clears a 1 m crate, which makes the
   * cover something to stand on and not only to hide behind.
   */
  jumpHeightMetres: 1.2,
  /**
   * The blaster's muzzle is 0.95 m out along the line of sight. Looking any
   * further down than this swings it back inside the player's own collider,
   * and a round born there is spent on the spot.
   */
  maxLookDownDegrees: 45,
  /** Facing the front rank, so a shot taken before you touch the mouse lands. */
  lookAt: new THREE.Vector3(0, TARGET.sizeMetres / 2, TARGET.frontRankZ),
};

export const MoveActions = {
  forward: "moveForward",
  back: "moveBack",
  left: "moveLeft",
  right: "moveRight",
  jump: "jump",
} as const;

export const GLOBAL_CONTEXT = "global";
export const SHOOTING_CONTEXT = "shooting";

export const SHOOTER_CONTEXTS: Record<string, ActionBindings> = {
  [GLOBAL_CONTEXT]: {
    resetArena: ["KeyR"],
  },
  [SHOOTING_CONTEXT]: {
    fire: [MouseButtons.left],
    [MoveActions.jump]: ["Space"],
    [MoveActions.forward]: ["KeyW"],
    [MoveActions.back]: ["KeyS"],
    [MoveActions.left]: ["KeyA"],
    [MoveActions.right]: ["KeyD"],
  },
};

/** Where each target stands on the floor: ranks, each staggered behind the last. */
export function targetPositions(): THREE.Vector3[] {
  const positions: THREE.Vector3[] = [];
  const columnSpan = (TARGET.columns - 1) * TARGET.spacingMetres;
  for (let rank = 0; rank < TARGET.ranks; rank += 1) {
    for (let column = 0; column < TARGET.columns; column += 1) {
      positions.push(
        new THREE.Vector3(
          column * TARGET.spacingMetres - columnSpan / 2 + (rank % 2) * TARGET.rankStaggerMetres,
          0,
          TARGET.frontRankZ - rank * TARGET.rankDepthMetres
        )
      );
    }
  }
  return positions;
}
