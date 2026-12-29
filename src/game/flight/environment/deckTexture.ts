import * as THREE from "three";
import {
  DECK_CENTER_Z,
  DECK_LENGTH,
  DECK_WIDTH,
  RUNWAY_HALF_WIDTH,
  UNITS_PER_METER,
} from "../deckLayout";

const TEXTURE_WIDTH = 4096;
const TEXTURE_HEIGHT = 768;

/** Both axes resolve to ~12.3 px per metre, so markings keep their proportions. */
const PX_PER_UNIT_X = TEXTURE_WIDTH / DECK_LENGTH;
const PX_PER_UNIT_Z = TEXTURE_HEIGHT / DECK_WIDTH;

/** Metre lengths as canvas pixels, along the deck (px) and across it (pz). */
const px = (metres: number): number => metres * UNITS_PER_METER * PX_PER_UNIT_X;
const pz = (metres: number): number => metres * UNITS_PER_METER * PX_PER_UNIT_Z;

/** World deck coordinates as canvas pixels. */
const atX = (deckX: number): number => (deckX + DECK_LENGTH / 2) * PX_PER_UNIT_X;
const atZ = (deckZ: number): number => (deckZ - DECK_CENTER_Z + DECK_WIDTH / 2) * PX_PER_UNIT_Z;

/** Positions measured in metres from either end of the deck. */
const fromStern = (metres: number): number => atX(-DECK_LENGTH / 2 + metres * UNITS_PER_METER);
const fromBow = (metres: number): number => atX(DECK_LENGTH / 2 - metres * UNITS_PER_METER);

const MARKING_COLOR = "#d5dae0";
const CATAPULT_COLOR = "rgba(20, 24, 30, 0.85)";
const PARKING_COLOR = "#c8a52e";
const MARKING_OPACITY = 0.9;

/** Real deck striping is 30-45 cm wide. */
const EDGE_LINE_M = 0.3;
const CENTERLINE_M = 0.45;
const FOUL_LINE_M = 0.45;

const CATAPULT_TRACK_M = { fromStern: 19, fromBow: 11, offset: 9, width: 0.8 };
const CENTERLINE_END_MARGIN_M = 8;
const ARRESTING_BAR_COUNT = 4;
const ARRESTING_BAR_SPACING_M = 14;
const ARRESTING_BAR_FIRST_M = 65;
const ARRESTING_BAR_WIDTH_M = 0.5;
const CHEVRON = { count: 5, fromBowM: 6, spacingM: 7, depthM: 5, insetM: 2, widthM: 0.8 };
const PARKING_LINE_INSET_M = 9;
const DECK_NUMBER = { text: "07", heightM: 12, fromSternM: 24 };

/** Procedural carrier deck: asphalt, a darker landing strip, and its markings. */
export default function createDeckTexture(): THREE.CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = TEXTURE_WIDTH;
  canvas.height = TEXTURE_HEIGHT;

  const context = canvas.getContext("2d");
  if (context) {
    paintAsphalt(context);
    paintLandingStrip(context);
    paintCatapultTracks(context);

    context.globalAlpha = MARKING_OPACITY;
    paintDeckEdges(context);
    paintCenterline(context);
    paintFoulLine(context);
    paintArrestingBars(context);
    paintBowChevrons(context);
    paintParkingLine(context);
    paintDeckNumber(context);
    context.globalAlpha = 1;
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.anisotropy = 8;
  return texture;
}

/** Fine per-pixel grain, soft worn patches, light chips - asphalt without an image asset. */
function paintAsphalt(context: CanvasRenderingContext2D): void {
  const image = context.createImageData(TEXTURE_WIDTH, TEXTURE_HEIGHT);
  const pixels = image.data;
  for (let i = 0; i < pixels.length; i += 4) {
    const value = 62 + (Math.random() - 0.5) * 44;
    pixels[i] = value;
    pixels[i + 1] = value;
    pixels[i + 2] = value + 3;
    pixels[i + 3] = 255;
  }
  context.putImageData(image, 0, 0);

  for (let i = 0; i < 44; i++) {
    const centerX = Math.random() * TEXTURE_WIDTH;
    const centerY = Math.random() * TEXTURE_HEIGHT;
    const radius = 120 + Math.random() * 320;
    const gradient = context.createRadialGradient(centerX, centerY, 0, centerX, centerY, radius);
    const shade = Math.random() > 0.4 ? "235, 235, 238" : "40, 40, 44";
    gradient.addColorStop(0, `rgba(${shade}, 0.10)`);
    gradient.addColorStop(1, "rgba(0, 0, 0, 0)");
    context.fillStyle = gradient;
    context.fillRect(centerX - radius, centerY - radius, radius * 2, radius * 2);
  }

  paintSpeckles(context, 24000, 0, TEXTURE_HEIGHT, () => 90 + Math.floor(Math.random() * 40));
}

/** The landing strip wears a darker, more scrubbed surface than the rest of the deck. */
function paintLandingStrip(context: CanvasRenderingContext2D): void {
  const top = atZ(-RUNWAY_HALF_WIDTH);
  const height = atZ(RUNWAY_HALF_WIDTH) - top;
  context.fillStyle = "rgba(14, 17, 24, 0.42)";
  context.fillRect(0, top, TEXTURE_WIDTH, height);
  // re-speckle so the darkened strip keeps the asphalt grain
  paintSpeckles(context, 14000, top, height, () => 70 + Math.floor(Math.random() * 40));
}

function paintSpeckles(
  context: CanvasRenderingContext2D,
  count: number,
  top: number,
  height: number,
  lightness: () => number
): void {
  for (let i = 0; i < count; i++) {
    const shade = lightness();
    context.fillStyle = `rgba(${shade}, ${shade}, ${shade}, ${0.2 + Math.random() * 0.25})`;
    context.fillRect(Math.random() * TEXTURE_WIDTH, top + Math.random() * height, 3, 3);
  }
}

/** Two scuffed rails running forward, where the shuttle would ride. */
function paintCatapultTracks(context: CanvasRenderingContext2D): void {
  const startX = fromStern(CATAPULT_TRACK_M.fromStern);
  const endX = fromBow(CATAPULT_TRACK_M.fromBow);
  context.fillStyle = CATAPULT_COLOR;
  for (const side of [-1, 1]) {
    const centreY = atZ(side * CATAPULT_TRACK_M.offset * UNITS_PER_METER);
    context.fillRect(
      startX,
      centreY - pz(CATAPULT_TRACK_M.width) / 2,
      endX - startX,
      pz(CATAPULT_TRACK_M.width)
    );
  }
}

function paintDeckEdges(context: CanvasRenderingContext2D): void {
  context.fillStyle = MARKING_COLOR;
  // the port edge doubles as the landing strip's port boundary
  context.fillRect(0, atZ(-RUNWAY_HALF_WIDTH), TEXTURE_WIDTH, pz(EDGE_LINE_M));
  const starboardEdge = atZ(DECK_CENTER_Z + DECK_WIDTH / 2);
  context.fillRect(0, starboardEdge - pz(EDGE_LINE_M), TEXTURE_WIDTH, pz(EDGE_LINE_M));
}

function paintCenterline(context: CanvasRenderingContext2D): void {
  context.fillStyle = MARKING_COLOR;
  const startX = fromStern(CENTERLINE_END_MARGIN_M);
  context.fillRect(
    startX,
    atZ(0) - pz(CENTERLINE_M) / 2,
    fromBow(CENTERLINE_END_MARGIN_M) - startX,
    pz(CENTERLINE_M)
  );
}

/** Dashed boundary between the landing area and the parking side of the deck. */
function paintFoulLine(context: CanvasRenderingContext2D): void {
  const y = atZ(RUNWAY_HALF_WIDTH) - pz(FOUL_LINE_M);
  const dash = px(6);
  const gap = px(4);
  context.fillStyle = MARKING_COLOR;
  for (let x = px(6); x < TEXTURE_WIDTH - px(6); x += dash + gap) {
    context.fillRect(x, y, dash, pz(FOUL_LINE_M));
  }
}

/** Short cross bars where the arresting wires lie, aft of midships. */
function paintArrestingBars(context: CanvasRenderingContext2D): void {
  const top = atZ(-RUNWAY_HALF_WIDTH);
  const height = atZ(RUNWAY_HALF_WIDTH) - top;
  context.fillStyle = MARKING_COLOR;

  for (let i = 0; i < ARRESTING_BAR_COUNT; i++) {
    const x = fromStern(ARRESTING_BAR_FIRST_M + i * ARRESTING_BAR_SPACING_M);
    context.fillRect(x, top, px(ARRESTING_BAR_WIDTH_M), height);
  }
}

/** Yellow bow ramp chevrons, thin enough to read as paint rather than blocks. */
function paintBowChevrons(context: CanvasRenderingContext2D): void {
  const top = atZ(-RUNWAY_HALF_WIDTH) + pz(CHEVRON.insetM);
  const bottom = atZ(RUNWAY_HALF_WIDTH) - pz(CHEVRON.insetM);
  const middle = atZ(0);

  context.strokeStyle = PARKING_COLOR;
  context.lineWidth = px(CHEVRON.widthM);
  context.lineJoin = "round";
  for (let i = 0; i < CHEVRON.count; i++) {
    const x = fromBow(CHEVRON.fromBowM + i * CHEVRON.spacingM);
    context.beginPath();
    context.moveTo(x - px(CHEVRON.depthM), top);
    context.lineTo(x, middle);
    context.lineTo(x - px(CHEVRON.depthM), bottom);
    context.stroke();
  }
}

/** Dashed taxi line through the parking area on the starboard side. */
function paintParkingLine(context: CanvasRenderingContext2D): void {
  const y = atZ(DECK_CENTER_Z + DECK_WIDTH / 2 - PARKING_LINE_INSET_M * UNITS_PER_METER);
  const dash = px(4);
  const gap = px(5);
  context.fillStyle = PARKING_COLOR;
  for (let x = px(10); x < TEXTURE_WIDTH - px(10); x += dash + gap) {
    context.fillRect(x, y, dash, pz(0.35));
  }
}

function paintDeckNumber(context: CanvasRenderingContext2D): void {
  const size = Math.round(px(DECK_NUMBER.heightM));
  context.save();
  context.translate(fromStern(DECK_NUMBER.fromSternM), atZ(0));
  context.rotate(-Math.PI / 2);
  context.fillStyle = MARKING_COLOR;
  context.font = `bold ${size}px Consolas, monospace`;
  context.textAlign = "center";
  context.textBaseline = "middle";
  context.fillText(DECK_NUMBER.text, 0, 0);
  context.restore();
}
