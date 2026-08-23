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
export const F16_SPAWN = { x: DECK_STERN_X + 17, y: DECK_TOP_Y + 2, z: 0 };

// flight-sim stick convention: ArrowDown pulls the nose up
export const FLIGHT_BINDINGS: ActionBindings = {
  throttleUp: ["KeyW"],
  throttleDown: ["KeyS"],
  pitchUp: ["ArrowDown"],
  pitchDown: ["ArrowUp"],
  rollLeft: ["ArrowLeft"],
  rollRight: ["ArrowRight"],
  yawLeft: ["KeyA"],
  yawRight: ["KeyD"],
  [FreeFlyActions.forward]: ["KeyW"],
  [FreeFlyActions.back]: ["KeyS"],
  [FreeFlyActions.left]: ["KeyA"],
  [FreeFlyActions.right]: ["KeyD"],
  [FreeFlyActions.up]: ["Space"],
  [FreeFlyActions.down]: ["ShiftLeft"],
};
