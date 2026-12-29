import * as THREE from "three";
import { DECK_CENTER_Z, DECK_WIDTH, RUNWAY_HALF_WIDTH } from "../deckLayout";

const TEXTURE_WIDTH = 2048;
const TEXTURE_HEIGHT = 512;

const MARKING_COLOR = "#c9ced4";
const CHEVRON_COLOR = "#d8b62a";
const MARKING_OPACITY = 0.85;
const EDGE_STRIPE_THICKNESS = 10;
const RUNWAY_EDGE_LINE_THICKNESS = 7;
const CENTERLINE_DASH = { length: 88, thickness: 16, gap: 160, margin: 60 };
const CHEVRON_COUNT = 5;
const RUNWAY_NUMBER = "07";

/** Deck z maps linearly onto canvas y. */
const toCanvasY = (deckZ: number): number =>
  ((deckZ - DECK_CENTER_Z + DECK_WIDTH / 2) / DECK_WIDTH) * TEXTURE_HEIGHT;

const RUNWAY_CENTER_Y = toCanvasY(0);
const RUNWAY_HALF_HEIGHT = (RUNWAY_HALF_WIDTH / DECK_WIDTH) * TEXTURE_HEIGHT;

/** Procedural carrier deck: asphalt, a darker runway band, and its markings. */
export default function createDeckTexture(): THREE.CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = TEXTURE_WIDTH;
  canvas.height = TEXTURE_HEIGHT;

  const context = canvas.getContext("2d");
  if (context) {
    paintAsphalt(context);
    paintRunwayBand(context);
    context.globalAlpha = MARKING_OPACITY;
    paintEdgeStripes(context);
    paintCenterlineDashes(context);
    paintThresholdChevrons(context);
    paintRunwayNumber(context);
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

  for (let i = 0; i < 34; i++) {
    const centerX = Math.random() * TEXTURE_WIDTH;
    const centerY = Math.random() * TEXTURE_HEIGHT;
    const radius = 50 + Math.random() * 160;
    const gradient = context.createRadialGradient(centerX, centerY, 0, centerX, centerY, radius);
    const shade = Math.random() > 0.4 ? "235, 235, 238" : "40, 40, 44";
    gradient.addColorStop(0, `rgba(${shade}, 0.10)`);
    gradient.addColorStop(1, "rgba(0, 0, 0, 0)");
    context.fillStyle = gradient;
    context.fillRect(centerX - radius, centerY - radius, radius * 2, radius * 2);
  }

  paintSpeckles(context, 9000, 0, TEXTURE_HEIGHT, () => 90 + Math.floor(Math.random() * 40));
}

/** The runway wears a darker, cooler surface than the rest of the deck. */
function paintRunwayBand(context: CanvasRenderingContext2D): void {
  const top = RUNWAY_CENTER_Y - RUNWAY_HALF_HEIGHT;
  const height = RUNWAY_HALF_HEIGHT * 2;
  context.fillStyle = "rgba(14, 17, 24, 0.45)";
  context.fillRect(0, top, TEXTURE_WIDTH, height);
  // re-speckle so the darkened band keeps the asphalt grain
  paintSpeckles(context, 5000, top, height, () => 70 + Math.floor(Math.random() * 40));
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
    context.fillRect(Math.random() * TEXTURE_WIDTH, top + Math.random() * height, 2, 2);
  }
}

/** Deck edge stripes; the port one doubles as the runway's port edge line. */
function paintEdgeStripes(context: CanvasRenderingContext2D): void {
  context.fillStyle = MARKING_COLOR;
  context.fillRect(0, 20, TEXTURE_WIDTH, EDGE_STRIPE_THICKNESS);
  context.fillRect(0, TEXTURE_HEIGHT - 30, TEXTURE_WIDTH, EDGE_STRIPE_THICKNESS);
  context.fillRect(
    0,
    RUNWAY_CENTER_Y + RUNWAY_HALF_HEIGHT - RUNWAY_EDGE_LINE_THICKNESS,
    TEXTURE_WIDTH,
    RUNWAY_EDGE_LINE_THICKNESS
  );
}

function paintCenterlineDashes(context: CanvasRenderingContext2D): void {
  const { length, thickness, gap, margin } = CENTERLINE_DASH;
  context.fillStyle = MARKING_COLOR;
  for (let x = margin; x < TEXTURE_WIDTH - margin; x += gap) {
    context.fillRect(x, RUNWAY_CENTER_Y - thickness / 2, length, thickness);
  }
}

/** Arrow chevrons at the bow, kept inside the runway band. */
function paintThresholdChevrons(context: CanvasRenderingContext2D): void {
  const top = RUNWAY_CENTER_Y - RUNWAY_HALF_HEIGHT + 16;
  const bottom = RUNWAY_CENTER_Y + RUNWAY_HALF_HEIGHT - 16;
  context.fillStyle = CHEVRON_COLOR;

  for (let i = 0; i < CHEVRON_COUNT; i++) {
    const x = TEXTURE_WIDTH - 80 - i * 44;
    context.beginPath();
    context.moveTo(x, top);
    context.lineTo(x + 24, RUNWAY_CENTER_Y);
    context.lineTo(x, bottom);
    context.lineTo(x - 16, bottom);
    context.lineTo(x + 8, RUNWAY_CENTER_Y);
    context.lineTo(x - 16, top);
    context.closePath();
    context.fill();
  }
}

function paintRunwayNumber(context: CanvasRenderingContext2D): void {
  context.save();
  context.translate(140, RUNWAY_CENTER_Y);
  context.rotate(-Math.PI / 2);
  context.fillStyle = MARKING_COLOR;
  context.font = "bold 128px Consolas, monospace";
  context.textAlign = "center";
  context.textBaseline = "middle";
  context.fillText(RUNWAY_NUMBER, 0, 0);
  context.restore();
}
