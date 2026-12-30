import * as THREE from "three";
import { ActionBindings, MouseButtons } from "@/core/systems/InputSystem";
import { FreeFlyActions } from "@/core/systems/rigs/FreeFlyRig";
import { DECK_STERN_X, DECK_TOP_Y } from "./deckLayout";

/** Combat weight of an F-16C, in kilograms. */
export const F16_MASS = 12000;

/**
 * On the carrier stern, a hand's width above where the gear holds the belly -
 * spawning inside geometry ejects the plane violently.
 */
export const F16_SPAWN = new THREE.Vector3(DECK_STERN_X + 17, DECK_TOP_Y + 1, 0);

/**
 * For marks drawn over the scene (gun sight, target brackets) and for the stars:
 * the sea's mirror camera sees only layer 0, so they are not drawn a second time
 * upside down in the water.
 */
export const OVERLAY_LAYER = 1;
/** Drawn after everything see-through in the scene, so smoke and spray never cover them. */
export const OVERLAY_RENDER_ORDER = 10;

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
    gearToggle: ["KeyG"],
    wheelBrakes: ["KeyB"],
    fireCannon: ["Space"],
    limiterOff: ["ShiftLeft"],
    // held, the mouse becomes the stick; released, the stick springs back
    stickGrip: [MouseButtons.left],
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
