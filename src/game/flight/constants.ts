import type { ActionBindings } from "@/core/systems/InputSystem";
import { FreeFlyActions } from "@/core/systems/rigs/FreeFlyRig";
import { DECK_STERN_X, DECK_TOP_Y } from "./deckLayout";

/** Arcade-scale gravity tuned for this scene's units - deliberately not 9.81. */
export const FLIGHT_GRAVITY_Y = -75;

/**
 * The model is ~128x62x128 world units with its origin near the belly line.
 * Spawn on the carrier stern, clear above the deck - spawning intersecting
 * geometry ejects the plane violently.
 */
export const F16_SPAWN = { x: DECK_STERN_X + 180, y: DECK_TOP_Y + 20, z: 0 };
export const F16_MASS = 40;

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
