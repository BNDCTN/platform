import { MouseButtons } from "@/core/systems/InputSystem";
import type { ActionBindings } from "@/core/systems/InputSystem";

export const LOGISTICS_GRAVITY_Y = -9.81;

export const CAMERA = {
  /** Narrow, so walls stay close to upright across the whole view. */
  fieldOfViewDegrees: 35,
  tiltDegrees: 55,
  distanceMeters: 26,
  followLagSeconds: 0.2,
  /** Far enough to hold the whole 54 m floor and the truck beside it. */
  overviewDistanceMeters: 70,
  nearMeters: 1,
  farMeters: 200,
};

/** The yard round the building, and what is behind the shift chooser before any floor exists. */
export const OUTDOORS_COLOR = 0xb9c5cc;

/** Pale on purpose: the saturated green, amber and red belong to the cylinders and the stock tiles. */
export const ROOM_COLORS = {
  ramp: 0xc6ccd1,
  central: 0xd3e0e8,
  corridor: 0xe6e1d6,
  terapia: 0xc9e6d1,
  khirurhiia: 0xcfdff3,
  kardiolohiia: 0xf3d3d8,
  reanimatsiia: 0xf5e4bb,
  skhid: 0xdfd4ee,
};
export const SHUT_ROOM_COLOR = 0xbcc3c8;

export const WALL = {
  /** Waist high and roofless, so every room is seen into from above. */
  heightMeters: 1.1,
  thicknessMeters: 0.3,
  curbHeightMeters: 0.25,
};

export const DOOR_WIDTH_METERS = 2.4;

/**
 * A real 10-liter cylinder is 0.14 m across. It is drawn two and a half times
 * as wide: at true size it would be nine pixels on screen and its state would
 * not read.
 */
export const CYLINDER = {
  radiusMeters: 0.17,
  bodyHeightMeters: 0.78,
  shoulderHeightMeters: 0.1,
  valveHeightMeters: 0.12,
};

/** Center to center between neighboring slots of a rack or the truck bed. */
export const SLOT_PITCH_METERS = 0.5;
export const RACK_BASE_HEIGHT_METERS = 0.12;

export const LOGIST = {
  /**
   * One square collider for the logist and the cart together. Its rotation is
   * locked, so it has to fit them whichever way they face.
   */
  colliderWidthMeters: 1.4,
  colliderHeightMeters: 1.7,
  /** An adult and a loaded steel cart. */
  massKg: 120,
  /** Brisk, so letting go of the keys stops the cart within a step or two. */
  accelerationMps2: 20,
  /** Slower than this counts as standing, which handling a cylinder requires. */
  standingBelowMps: 0.15,
  start: { x: 13.25, z: 9 },
};

export const Actions = {
  moveNorth: "moveNorth",
  moveSouth: "moveSouth",
  moveWest: "moveWest",
  moveEast: "moveEast",
  put: "putCylinder",
  take: "takeCylinder",
  anyOtherCylinder: "anyOtherCylinder",
  overview: "overview",
  pause: "pause",
  resume: "resume",
  restart: "restartShift",
  leave: "leaveShift",
  nextShift: "nextShift",
  chooseShift: ["chooseShift1", "chooseShift2", "chooseShift3"],
} as const;

/** Moving round whichever screen is up, and taking the option the highlight or the cursor is on. */
export const MenuActions = {
  previous: "menuPrevious",
  next: "menuNext",
  confirm: "menuConfirm",
  click: "menuClick",
} as const;

export const CHOOSING_CONTEXT = "choosingShift";
export const SHIFT_CONTEXT = "shift";
export const PAUSED_CONTEXT = "paused";
export const REPORT_CONTEXT = "report";
/** Active beside whichever of the three screen contexts is up. */
export const MENU_CONTEXT = "menu";

/**
 * Every option on a screen has a key of its own, and can also be walked to
 * with the arrows or clicked: all three arrive as actions, because gameplay
 * listeners live only in the input system.
 */
export const LOGISTICS_CONTEXTS: Record<string, ActionBindings> = {
  [MENU_CONTEXT]: {
    [MenuActions.previous]: ["ArrowLeft", "ArrowUp", "KeyA", "KeyW"],
    [MenuActions.next]: ["ArrowRight", "ArrowDown", "KeyD", "KeyS"],
    [MenuActions.confirm]: ["Enter", "NumpadEnter", "Space"],
    [MenuActions.click]: [MouseButtons.left],
  },
  [CHOOSING_CONTEXT]: {
    [Actions.chooseShift[0]]: ["Digit1", "Numpad1"],
    [Actions.chooseShift[1]]: ["Digit2", "Numpad2"],
    [Actions.chooseShift[2]]: ["Digit3", "Numpad3"],
  },
  [SHIFT_CONTEXT]: {
    [Actions.moveNorth]: ["KeyW", "ArrowUp"],
    [Actions.moveSouth]: ["KeyS", "ArrowDown"],
    [Actions.moveWest]: ["KeyA", "ArrowLeft"],
    [Actions.moveEast]: ["KeyD", "ArrowRight"],
    [Actions.put]: ["KeyE"],
    [Actions.take]: ["KeyQ"],
    [Actions.anyOtherCylinder]: ["ShiftLeft", "ShiftRight"],
    [Actions.overview]: ["KeyM"],
    [Actions.pause]: ["Escape"],
  },
  [PAUSED_CONTEXT]: {
    [Actions.resume]: ["Escape"],
    [Actions.restart]: ["KeyR"],
    [Actions.leave]: ["KeyL"],
  },
  [REPORT_CONTEXT]: {
    [Actions.nextShift]: ["KeyN"],
    [Actions.restart]: ["KeyR"],
    [Actions.leave]: ["KeyL"],
  },
};
