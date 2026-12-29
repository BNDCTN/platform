import * as THREE from "three";
import type { ActionBindings } from "@/core/systems/InputSystem";
import { FreeFlyActions } from "@/core/systems/rigs/FreeFlyRig";
import { DECK_STERN_X, DECK_TOP_Y } from "./deckLayout";
import { EARTH_GRAVITY_MPS2 } from "./units";

export const FLIGHT_GRAVITY_Y = -EARTH_GRAVITY_MPS2;

/** Combat weight of an F-16C, in kilograms. */
export const F16_MASS = 12000;

/**
 * On the carrier stern, clear above the deck - spawning inside geometry ejects
 * the plane violently.
 */
export const F16_SPAWN = new THREE.Vector3(DECK_STERN_X + 17, DECK_TOP_Y + 2, 0);

export const GLOBAL_CONTEXT = "global";
export const FLIGHT_CONTEXT = "flight";
export const SPECTATOR_CONTEXT = "spectator";

/**
 * Flying and spectating claim the same WASD keys, so they are separate contexts
 * rather than one map: whichever is active is the one those keys mean.
 */
export const INPUT_CONTEXTS: Record<string, ActionBindings> = {
  [GLOBAL_CONTEXT]: {
    respawn: ["KeyR"],
  },
  // flight-sim stick convention: ArrowDown pulls the nose up
  [FLIGHT_CONTEXT]: {
    throttleUp: ["KeyW"],
    throttleDown: ["KeyS"],
    pitchUp: ["ArrowDown"],
    pitchDown: ["ArrowUp"],
    rollLeft: ["ArrowLeft"],
    rollRight: ["ArrowRight"],
    yawLeft: ["KeyA"],
    yawRight: ["KeyD"],
  },
  [SPECTATOR_CONTEXT]: {
    [FreeFlyActions.forward]: ["KeyW"],
    [FreeFlyActions.back]: ["KeyS"],
    [FreeFlyActions.left]: ["KeyA"],
    [FreeFlyActions.right]: ["KeyD"],
    [FreeFlyActions.up]: ["Space"],
    [FreeFlyActions.down]: ["ShiftLeft"],
  },
};
