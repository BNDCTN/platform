import { Part, ball, boulder, box, cone, prism } from "@/core/lowpoly/lowPoly";
import type { PropId } from "@/game/logistics/furnishingPlan";

/**
 * Every piece stands on the floor with its origin under its middle and its
 * front toward +z, and fits the footprint the furnishing plan gives it. A
 * `glow` part is a lit screen. Nothing here is the green, amber or red a
 * cylinder's state is told by.
 */
export const LINEN = 0xf2f4f6;
const MATTRESS = 0xe6e9ec;
export const BLANKET = 0xa9c9e8;
const BLANKET_FOLD = 0x7fa9d4;
const BED_FRAME = 0xc9d1d8;
const BED_BOARD = 0x9aa7b2;
const STEEL = 0xb4bec7;
const DARK_STEEL = 0x56646e;
const CASING = 0xe9eef2;
const CASING_SHADE = 0xcdd6dc;
const WOOD = 0xc9a77a;
const WOOD_PALE = 0xe6dcc8;
const WOOD_DARK = 0x9a7b55;
const CARDBOARD = 0xc9a36b;
const CARDBOARD_SHADE = 0xb58d58;
const BIN_BLUE = 0x6c9bd1;
const BIN_PALE = 0x8fb3dc;
const UPHOLSTERY = 0x6f8fb0;
const CUSHION = 0x86a6c6;
const LEAF = 0x2f6f4a;
const LEAF_PALE = 0x4a8c5f;
const POT = 0xe9e4da;
const SOIL = 0x5b4636;
const TIRE = 0x2b3238;
const SCREEN_BEZEL = 0x39444d;
const SCREEN_GLOW = 0x8fe9ff;
const SCREEN_GLOW_BLUE = 0x9fc4ff;
const DUST_SHEET = 0xe4e1d8;
const DUST_SHEET_SHADE = 0xd3cfc4;

const castor = (x: number, z: number): Part => ({
  shape: prism(8, 0.05, 0.04),
  at: [x, 0.05, z],
  color: TIRE,
  tiltDegrees: [0, 0, 90],
  mirrored: true,
});

/** Head toward -z, where the wall is; the panel over it is where the oxygen comes out of the wall. */
const BED: readonly Part[] = [
  { shape: box(0.06, 0.26, 0.06), at: [0.4, 0.13, -0.9], color: DARK_STEEL, mirrored: true },
  { shape: box(0.06, 0.26, 0.06), at: [0.4, 0.13, 0.9], color: DARK_STEEL, mirrored: true },
  { shape: box(0.9, 0.12, 1.95), at: [0, 0.32, 0], color: BED_FRAME },
  { shape: box(0.86, 0.14, 1.9), at: [0, 0.45, 0], color: MATTRESS },
  { shape: box(0.88, 0.06, 1.2), at: [0, 0.54, 0.3], color: BLANKET },
  { shape: box(0.88, 0.1, 0.25), at: [0, 0.57, 0.82], color: BLANKET_FOLD },
  { shape: box(0.56, 0.1, 0.34), at: [0, 0.57, -0.72], color: LINEN },
  { shape: box(0.95, 0.75, 0.06), at: [0, 0.6, -0.995], color: BED_BOARD },
  { shape: box(0.95, 0.45, 0.05), at: [0, 0.5, 1], color: BED_BOARD },
  { shape: box(0.03, 0.2, 0.9), at: [0.45, 0.62, -0.1], color: STEEL, mirrored: true },
  { shape: box(0.04, 0.5, 0.04), at: [0.36, 1.1, -1], color: STEEL, mirrored: true },
  { shape: box(0.82, 0.14, 0.05), at: [0, 1.3, -1], color: CASING },
  { shape: box(0.07, 0.07, 0.02), at: [0.24, 1.3, -0.97], color: SCREEN_GLOW, role: "glow" },
];

const BEDSIDE_CABINET: readonly Part[] = [
  { shape: box(0.42, 0.55, 0.42), at: [0, 0.3, 0], color: WOOD_PALE },
  { shape: box(0.45, 0.04, 0.45), at: [0, 0.59, 0], color: WOOD },
  { shape: box(0.36, 0.02, 0.02), at: [0, 0.4, 0.215], color: WOOD_DARK },
  { shape: prism(6, 0.04, 0.09), at: [0.1, 0.655, 0.05], color: BIN_BLUE },
  { shape: box(0.16, 0.03, 0.12), at: [-0.08, 0.625, -0.05], color: 0x8a7fb5 },
];

const IV_STAND: readonly Part[] = [
  { shape: box(0.3, 0.04, 0.06), at: [0, 0.03, 0], color: DARK_STEEL },
  { shape: box(0.06, 0.04, 0.3), at: [0, 0.03, 0], color: DARK_STEEL },
  { shape: prism(6, 0.015, 1.7), at: [0, 0.87, 0], color: STEEL },
  { shape: box(0.24, 0.02, 0.02), at: [0, 1.7, 0], color: STEEL },
  { shape: box(0.1, 0.16, 0.04), at: [0.08, 1.58, 0], color: 0xdff1fb },
];

const MONITOR_STAND: readonly Part[] = [
  { shape: prism(6, 0.18, 0.05), at: [0, 0.03, 0], color: DARK_STEEL },
  { shape: prism(6, 0.02, 1.15), at: [0, 0.6, 0], color: STEEL },
  { shape: box(0.26, 0.03, 0.2), at: [0, 0.8, 0.02], color: STEEL },
  { shape: box(0.36, 0.28, 0.1), at: [0, 1.28, 0], color: SCREEN_BEZEL },
  { shape: box(0.3, 0.2, 0.02), at: [0, 1.29, 0.055], color: SCREEN_GLOW, role: "glow" },
];

const VENTILATOR: readonly Part[] = [
  { shape: box(0.48, 0.1, 0.44), at: [0, 0.05, 0], color: DARK_STEEL },
  { shape: box(0.44, 0.7, 0.4), at: [0, 0.45, 0], color: CASING },
  { shape: box(0.4, 0.3, 0.3), at: [0, 0.96, 0], color: CASING_SHADE },
  { shape: box(0.28, 0.18, 0.02), at: [0, 0.98, 0.155], color: SCREEN_GLOW_BLUE, role: "glow" },
  { shape: prism(6, 0.025, 0.5), at: [0.2, 0.75, 0.16], color: BED_BOARD, tiltDegrees: [35, 0, -20] },
];

const PRIVACY_SCREEN: readonly Part[] = [
  ...[-0.53, 0, 0.53].map(
    (x): Part => ({ shape: box(0.5, 1.2, 0.03), at: [x, 0.85, 0], color: 0xcfe0ee })
  ),
  ...[-0.79, -0.265, 0.265, 0.79].map(
    (x): Part => ({ shape: box(0.03, 1.5, 0.03), at: [x, 0.75, 0], color: STEEL })
  ),
];

/** The public side is the front; whoever works at it stands behind, at -z, where the screen faces. */
const NURSE_DESK: readonly Part[] = [
  { shape: box(1.8, 0.05, 0.7), at: [0, 0.75, 0], color: WOOD },
  { shape: box(1.8, 0.72, 0.05), at: [0, 0.36, 0.32], color: CASING },
  { shape: box(0.05, 0.72, 0.7), at: [0.875, 0.36, 0], color: CASING, mirrored: true },
  { shape: box(1.8, 0.22, 0.12), at: [0, 0.88, 0.29], color: CASING_SHADE },
  { shape: box(1.8, 0.03, 0.16), at: [0, 1, 0.29], color: WOOD },
  { shape: box(0.06, 0.1, 0.06), at: [-0.35, 0.83, -0.02], color: SCREEN_BEZEL },
  { shape: box(0.4, 0.28, 0.04), at: [-0.35, 1.02, -0.02], color: SCREEN_BEZEL },
  { shape: box(0.34, 0.22, 0.01), at: [-0.35, 1.02, -0.045], color: SCREEN_GLOW, role: "glow" },
  { shape: box(0.34, 0.02, 0.12), at: [-0.35, 0.79, -0.22], color: SCREEN_BEZEL },
  { shape: box(0.22, 0.012, 0.3), at: [0.32, 0.785, -0.1], color: LINEN },
  { shape: prism(6, 0.04, 0.1), at: [0.62, 0.83, -0.18], color: BIN_BLUE },
];

const COUNTER: readonly Part[] = [
  { shape: box(1.4, 0.86, 0.55), at: [0, 0.43, 0], color: CASING },
  { shape: box(1.42, 0.04, 0.57), at: [0, 0.88, 0], color: STEEL },
  { shape: box(0.4, 0.02, 0.3), at: [0.35, 0.905, 0], color: 0x8c9aa5 },
  { shape: prism(6, 0.02, 0.2), at: [0.35, 1, -0.2], color: STEEL },
  ...[-0.35, 0, 0.35].map(
    (x): Part => ({ shape: box(0.02, 0.7, 0.01), at: [x, 0.43, 0.28], color: CASING_SHADE })
  ),
  { shape: box(0.2, 0.14, 0.2), at: [-0.4, 0.97, 0], color: SCREEN_GLOW_BLUE },
  { shape: prism(6, 0.04, 0.18), at: [-0.1, 0.99, 0.05], color: LINEN },
];

const WARDROBE: readonly Part[] = [
  { shape: box(0.9, 1.8, 0.5), at: [0, 0.9, 0], color: WOOD_PALE },
  { shape: box(0.94, 0.05, 0.54), at: [0, 1.81, 0], color: WOOD },
  { shape: box(0.02, 1.7, 0.01), at: [0, 0.9, 0.255], color: WOOD_DARK },
  { shape: box(0.02, 0.2, 0.03), at: [0.06, 1, 0.26], color: DARK_STEEL, mirrored: true },
];

const SOFA: readonly Part[] = [
  { shape: box(1.6, 0.3, 0.7), at: [0, 0.25, 0], color: UPHOLSTERY },
  { shape: box(0.72, 0.12, 0.5), at: [0.38, 0.44, 0.08], color: CUSHION, mirrored: true },
  { shape: box(1.6, 0.45, 0.16), at: [0, 0.6, -0.27], color: UPHOLSTERY },
  { shape: box(0.14, 0.3, 0.7), at: [0.73, 0.5, 0], color: UPHOLSTERY, mirrored: true },
  { shape: box(0.08, 0.1, 0.08), at: [0.7, 0.05, 0.25], color: DARK_STEEL, mirrored: true },
  { shape: box(0.08, 0.1, 0.08), at: [0.7, 0.05, -0.25], color: DARK_STEEL, mirrored: true },
];

const BENCH: readonly Part[] = [
  ...[-0.53, 0, 0.53].flatMap((x): Part[] => [
    { shape: box(0.46, 0.05, 0.42), at: [x, 0.45, 0.03], color: CUSHION },
    { shape: box(0.46, 0.35, 0.04), at: [x, 0.72, -0.2], color: CUSHION },
  ]),
  { shape: box(1.6, 0.06, 0.08), at: [0, 0.39, 0], color: DARK_STEEL },
  { shape: box(0.06, 0.38, 0.4), at: [0.7, 0.19, 0], color: DARK_STEEL, mirrored: true },
];

const PLANT: readonly Part[] = [
  { shape: prism(8, 0.17, 0.32, 0.21), at: [0, 0.16, 0], color: POT },
  { shape: prism(8, 0.19, 0.02), at: [0, 0.33, 0], color: SOIL },
  { shape: prism(5, 0.02, 0.3), at: [0, 0.48, 0], color: SOIL },
  { shape: ball(0.26), at: [0, 0.75, 0], color: LEAF },
  { shape: ball(0.2), at: [0.12, 0.98, 0.05], color: LEAF_PALE },
  { shape: ball(0.18), at: [-0.12, 0.92, -0.06], color: LEAF },
  { shape: cone(5, 0.09, 0.34), at: [0.02, 1.2, -0.02], color: LEAF_PALE },
];

const VENDING_PRODUCTS = [0x5fa8d3, 0xffffff, 0xb497d6, 0x7bdff2];

const VENDING_MACHINE: readonly Part[] = [
  { shape: box(0.9, 1.8, 0.68), at: [0, 0.9, -0.01], color: 0x3f5c7a },
  { shape: box(0.55, 1.1, 0.02), at: [-0.12, 1.1, 0.33], color: 0xd6f0ff, role: "glow" },
  ...[0.75, 1.1, 1.45].flatMap((y, row) =>
    [-0.3, -0.12, 0.06].map(
      (x, column): Part => ({
        shape: box(0.1, 0.18, 0.03),
        at: [x, y, 0.345],
        color: VENDING_PRODUCTS[(row + column) % VENDING_PRODUCTS.length],
      })
    )
  ),
  { shape: box(0.16, 0.5, 0.02), at: [0.32, 1.1, 0.335], color: CASING },
  { shape: box(0.5, 0.16, 0.02), at: [-0.12, 0.35, 0.335], color: 0x22303a },
  { shape: box(0.9, 0.14, 0.03), at: [0, 1.72, 0.335], color: 0x9fd8ff, role: "glow" },
];

const WATER_COOLER: readonly Part[] = [
  { shape: box(0.34, 0.95, 0.34), at: [0, 0.475, 0], color: CASING },
  { shape: box(0.2, 0.12, 0.02), at: [0, 0.75, 0.175], color: BED_BOARD },
  { shape: prism(8, 0.13, 0.36), at: [0, 1.15, 0], color: 0x9fd2ee },
  { shape: prism(8, 0.06, 0.06), at: [0, 1.36, 0], color: 0x6aa9d8 },
];

const GURNEY: readonly Part[] = [
  castor(0.3, -0.8),
  castor(0.3, 0.8),
  { shape: box(0.04, 0.5, 0.04), at: [0.3, 0.34, -0.75], color: STEEL, mirrored: true },
  { shape: box(0.04, 0.5, 0.04), at: [0.3, 0.34, 0.75], color: STEEL, mirrored: true },
  { shape: box(0.7, 0.06, 1.9), at: [0, 0.62, 0], color: STEEL },
  { shape: box(0.66, 0.1, 1.85), at: [0, 0.7, 0], color: 0x6c8fb2 },
  { shape: box(0.4, 0.07, 0.3), at: [0, 0.78, -0.7], color: LINEN },
  { shape: box(0.02, 0.18, 1), at: [0.35, 0.82, 0.1], color: STEEL, mirrored: true },
  { shape: box(0.6, 0.03, 0.03), at: [0, 0.95, -0.98], color: DARK_STEEL },
];

const INSTRUMENT_CART: readonly Part[] = [
  castor(0.22, -0.34),
  castor(0.22, 0.34),
  { shape: box(0.03, 0.82, 0.03), at: [0.23, 0.49, -0.37], color: STEEL, mirrored: true },
  { shape: box(0.03, 0.82, 0.03), at: [0.23, 0.49, 0.37], color: STEEL, mirrored: true },
  { shape: box(0.5, 0.03, 0.8), at: [0, 0.88, 0], color: STEEL },
  { shape: box(0.5, 0.03, 0.8), at: [0, 0.4, 0], color: STEEL },
  { shape: box(0.3, 0.05, 0.4), at: [0.02, 0.92, -0.12], color: LINEN },
  { shape: box(0.18, 0.12, 0.18), at: [-0.1, 0.96, 0.24], color: BIN_BLUE },
  { shape: prism(8, 0.09, 0.07), at: [0.12, 0.93, 0.26], color: BED_FRAME },
  { shape: box(0.36, 0.2, 0.5), at: [0, 0.52, 0], color: 0x9fb7c9 },
];

const SHELF_BOXES: ReadonlyArray<{ x: number; shelf: number; width: number; height: number; color: number }> = [
  { x: -0.68, shelf: 0, width: 0.5, height: 0.38, color: CARDBOARD },
  { x: -0.14, shelf: 0, width: 0.4, height: 0.3, color: CARDBOARD_SHADE },
  { x: 0.55, shelf: 0, width: 0.7, height: 0.34, color: BIN_BLUE },
  { x: -0.6, shelf: 1, width: 0.6, height: 0.3, color: BIN_PALE },
  { x: 0.05, shelf: 1, width: 0.46, height: 0.4, color: CARDBOARD },
  { x: 0.62, shelf: 1, width: 0.5, height: 0.26, color: CASING },
  { x: -0.5, shelf: 2, width: 0.8, height: 0.3, color: CARDBOARD_SHADE },
  { x: 0.45, shelf: 2, width: 0.44, height: 0.36, color: CARDBOARD },
];
const SHELF_TOPS_METERS = [0.14, 0.68, 1.22];

const SHELF_UNIT: readonly Part[] = [
  ...[-0.97, 0, 0.97].map(
    (x): Part => ({ shape: box(0.06, 1.8, 0.6), at: [x, 0.9, 0], color: 0x4f6f8c })
  ),
  ...[0.12, 0.66, 1.2, 1.76].map(
    (y): Part => ({ shape: box(2, 0.04, 0.58), at: [0, y, 0], color: STEEL })
  ),
  ...SHELF_BOXES.map(
    ({ x, shelf, width, height, color }): Part => ({
      shape: box(width, height, 0.44),
      at: [x, SHELF_TOPS_METERS[shelf] + height / 2, 0.02],
      color,
    })
  ),
];

const PALLET: readonly Part[] = [
  ...[-0.45, 0, 0.45].map(
    (z): Part => ({ shape: box(1.2, 0.1, 0.1), at: [0, 0.05, z], color: WOOD_DARK })
  ),
  { shape: box(1.2, 0.03, 1), at: [0, 0.115, 0], color: WOOD },
  { shape: box(0.55, 0.4, 0.45), at: [0.29, 0.33, -0.25], color: CARDBOARD, mirrored: true },
  { shape: box(0.55, 0.4, 0.45), at: [0.29, 0.33, 0.25], color: CARDBOARD_SHADE, mirrored: true },
  { shape: box(0.55, 0.38, 0.45), at: [-0.29, 0.72, -0.25], color: CARDBOARD_SHADE },
  { shape: box(0.5, 0.3, 0.42), at: [0.27, 0.68, 0.22], color: CASING, tiltDegrees: [0, 12, 0] },
];

const CRATE_STACK: readonly Part[] = [
  { shape: box(0.78, 0.5, 0.78), at: [0, 0.25, 0], color: BIN_BLUE },
  { shape: box(0.8, 0.05, 0.8), at: [0, 0.48, 0], color: 0x4f7fb8 },
  { shape: box(0.7, 0.45, 0.7), at: [0.02, 0.725, -0.02], color: BIN_PALE, tiltDegrees: [0, 9, 0] },
  { shape: box(0.72, 0.05, 0.72), at: [0.02, 0.93, -0.02], color: BIN_BLUE, tiltDegrees: [0, 9, 0] },
];

const ALUMINUM = 0xc9ced3;

const LADDER: readonly Part[] = [
  { shape: box(0.05, 1.66, 0.05), at: [0.26, 0.8, 0.21], color: ALUMINUM, tiltDegrees: [-14, 0, 0], mirrored: true },
  { shape: box(0.05, 1.66, 0.05), at: [0.26, 0.8, -0.21], color: ALUMINUM, tiltDegrees: [14, 0, 0], mirrored: true },
  ...[
    [0.35, 0.32],
    [0.7, 0.24],
    [1.05, 0.15],
    [1.4, 0.06],
  ].map(([y, z]): Part => ({ shape: box(0.5, 0.03, 0.08), at: [0, y, z], color: ALUMINUM })),
  { shape: box(0.56, 0.05, 0.2), at: [0, 1.6, 0], color: BED_BOARD },
];

const PAINT_BUCKETS: readonly Part[] = [
  { shape: prism(10, 0.14, 0.28), at: [-0.18, 0.14, 0], color: LINEN },
  { shape: prism(10, 0.15, 0.02), at: [-0.18, 0.29, 0], color: BED_BOARD },
  { shape: prism(10, 0.11, 0.22), at: [0.16, 0.11, 0.04], color: 0x9fb7c9 },
  { shape: box(0.24, 0.06, 0.06), at: [0.14, 0.26, 0.04], color: CASING, tiltDegrees: [0, 30, 0] },
];

/** White with a blue band, not road orange: orange is the color of a call. */
const CONE: readonly Part[] = [
  { shape: box(0.34, 0.03, 0.34), at: [0, 0.015, 0], color: SCREEN_BEZEL },
  { shape: cone(8, 0.13, 0.5), at: [0, 0.28, 0], color: LINEN },
  { shape: prism(8, 0.085, 0.1, 0.06), at: [0, 0.27, 0], color: 0x4f86c6 },
];

const DUST_SHEET_PILE: readonly Part[] = [
  { shape: box(1.5, 0.08, 1), at: [0, 0.04, 0], color: DUST_SHEET_SHADE },
  { shape: box(1.4, 0.6, 0.9), at: [0, 0.32, 0], color: DUST_SHEET },
  { shape: box(0.8, 0.25, 0.6), at: [-0.2, 0.72, 0.05], color: DUST_SHEET, tiltDegrees: [0, 12, 0] },
  { shape: boulder(0.36), at: [0.42, 0.6, -0.05], color: DUST_SHEET_SHADE },
];

const PLANK_PILE: readonly Part[] = [
  { shape: box(1.6, 0.05, 0.14), at: [0, 0.025, -0.16], color: WOOD },
  { shape: box(1.6, 0.05, 0.14), at: [0, 0.025, 0], color: WOOD_PALE },
  { shape: box(1.6, 0.05, 0.14), at: [0, 0.025, 0.16], color: WOOD },
  { shape: box(1.5, 0.05, 0.14), at: [0.03, 0.075, -0.08], color: WOOD_DARK, tiltDegrees: [0, 3, 0] },
  { shape: box(1.5, 0.05, 0.14), at: [-0.02, 0.075, 0.1], color: WOOD, tiltDegrees: [0, -4, 0] },
];

export const FURNITURE: Record<PropId, readonly Part[]> = {
  bed: BED,
  bedsideCabinet: BEDSIDE_CABINET,
  ivStand: IV_STAND,
  monitorStand: MONITOR_STAND,
  ventilator: VENTILATOR,
  privacyScreen: PRIVACY_SCREEN,
  nurseDesk: NURSE_DESK,
  counter: COUNTER,
  wardrobe: WARDROBE,
  sofa: SOFA,
  bench: BENCH,
  plant: PLANT,
  vendingMachine: VENDING_MACHINE,
  waterCooler: WATER_COOLER,
  gurney: GURNEY,
  instrumentCart: INSTRUMENT_CART,
  shelfUnit: SHELF_UNIT,
  pallet: PALLET,
  crateStack: CRATE_STACK,
  ladder: LADDER,
  paintBuckets: PAINT_BUCKETS,
  cone: CONE,
  dustSheet: DUST_SHEET_PILE,
  plankPile: PLANK_PILE,
};
