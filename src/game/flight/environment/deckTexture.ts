import * as THREE from "three";
import { TYPEFACE_STACK } from "@/ui/typeface";
import {
  ARRESTING_WIRES_FROM_STERN,
  DECK_CENTER_Z,
  DECK_LENGTH,
  DECK_WIDTH,
  RUNWAY_HALF_WIDTH,
} from "@/game/flight/deckLayout";

const TEXTURE_WIDTH = 4096;
const TEXTURE_HEIGHT = 1024;

/** Both axes resolve to 12-13 px per meter, so markings keep their proportions. */
const px = (meters: number): number => (meters * TEXTURE_WIDTH) / DECK_LENGTH;
const pz = (meters: number): number => (meters * TEXTURE_HEIGHT) / DECK_WIDTH;

const atX = (deckX: number): number => px(deckX + DECK_LENGTH / 2);
const atZ = (deckZ: number): number => pz(deckZ - DECK_CENTER_Z + DECK_WIDTH / 2);

const fromStern = (meters: number): number => atX(-DECK_LENGTH / 2 + meters);
const fromBow = (meters: number): number => atX(DECK_LENGTH / 2 - meters);

const MARKING_COLOR = "#d5dae0";
const CATAPULT_COLOR = "rgba(20, 24, 30, 0.85)";
const PARKING_COLOR = "#c8a52e";
const MARKING_OPACITY = 0.9;

/** Real deck striping is 30-45 cm wide. */
const EDGE_LINE_M = 0.3;
const CENTERLINE_M = 0.45;
const FOUL_LINE_M = 0.45;

/** 94 m of track, as on the real ship. */
const CATAPULT_TRACK = { lengthM: 94, fromBow: 11, offset: 7, width: 0.8 };
const CENTERLINE_END_MARGIN_M = 8;
const ARRESTING_BAR_WIDTH_M = 0.5;
const CHEVRON = { count: 5, fromBowM: 6, spacingM: 7, depthM: 5, insetM: 2, widthM: 0.8 };
const PARKING_LINE_Z_M = 20.5;
/** [stern x, bow x, inboard z, outboard z]. */
const ELEVATORS: ReadonlyArray<readonly [number, number, number, number]> = [
  [-96, -70, 23.5, 36.4],
  [8, 34, 23.5, 36.4],
  [-22, 4, -26, -39.4],
];
const ELEVATOR_LINE_M = 0.35;
const DECK_NUMBER = { text: "07", heightM: 12, fromSternM: 44 };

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
    paintParkingLines(context);
    paintElevators(context);
    paintDeckNumber(context);
    context.globalAlpha = 1;
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 8;
  return texture;
}

function paintAsphalt(context: CanvasRenderingContext2D): void {
  const image = context.createImageData(TEXTURE_WIDTH, TEXTURE_HEIGHT);
  const pixels = image.data;
  for (let i = 0; i < pixels.length; i += 4) {
    const value = 70 + (Math.random() - 0.5) * 12;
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

  paintSpeckles(context, 9000, 0, TEXTURE_HEIGHT, () => 80 + Math.floor(Math.random() * 30));
}

function paintLandingStrip(context: CanvasRenderingContext2D): void {
  const top = atZ(-RUNWAY_HALF_WIDTH);
  const height = atZ(RUNWAY_HALF_WIDTH) - top;
  context.fillStyle = "rgba(14, 17, 24, 0.42)";
  context.fillRect(0, top, TEXTURE_WIDTH, height);
  // re-speckle so the darkened strip keeps the asphalt grain
  paintSpeckles(context, 5000, top, height, () => 66 + Math.floor(Math.random() * 30));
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

function paintCatapultTracks(context: CanvasRenderingContext2D): void {
  const endX = fromBow(CATAPULT_TRACK.fromBow);
  const startX = endX - px(CATAPULT_TRACK.lengthM);
  context.fillStyle = CATAPULT_COLOR;
  for (const side of [-1, 1]) {
    const centerY = atZ(side * CATAPULT_TRACK.offset);
    context.fillRect(
      startX,
      centerY - pz(CATAPULT_TRACK.width) / 2,
      endX - startX,
      pz(CATAPULT_TRACK.width)
    );
  }
}

function paintDeckEdges(context: CanvasRenderingContext2D): void {
  context.fillStyle = MARKING_COLOR;
  // the starboard boundary is the dashed foul line
  context.fillRect(0, atZ(-RUNWAY_HALF_WIDTH), TEXTURE_WIDTH, pz(EDGE_LINE_M));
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

function paintFoulLine(context: CanvasRenderingContext2D): void {
  const y = atZ(RUNWAY_HALF_WIDTH) - pz(FOUL_LINE_M);
  const dash = px(6);
  const gap = px(4);
  context.fillStyle = MARKING_COLOR;
  for (let x = px(6); x < TEXTURE_WIDTH - px(6); x += dash + gap) {
    context.fillRect(x, y, dash, pz(FOUL_LINE_M));
  }
}

function paintArrestingBars(context: CanvasRenderingContext2D): void {
  const top = atZ(-RUNWAY_HALF_WIDTH);
  const height = atZ(RUNWAY_HALF_WIDTH) - top;
  context.fillStyle = MARKING_COLOR;

  ARRESTING_WIRES_FROM_STERN.forEach((meters) => {
    context.fillRect(fromStern(meters), top, px(ARRESTING_BAR_WIDTH_M), height);
  });
}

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

function paintParkingLines(context: CanvasRenderingContext2D): void {
  const dash = px(4);
  const gap = px(5);
  context.fillStyle = PARKING_COLOR;
  for (const side of [-1, 1]) {
    const y = atZ(side * PARKING_LINE_Z_M);
    for (let x = px(10); x < TEXTURE_WIDTH - px(10); x += dash + gap) {
      context.fillRect(x, y, dash, pz(0.35));
    }
  }
}

function paintElevators(context: CanvasRenderingContext2D): void {
  context.strokeStyle = MARKING_COLOR;
  context.lineWidth = px(ELEVATOR_LINE_M);
  context.lineJoin = "miter";
  ELEVATORS.forEach(([sternX, bowX, inboardZ, outboardZ]) => {
    const top = Math.min(atZ(inboardZ), atZ(outboardZ));
    const height = Math.abs(atZ(outboardZ) - atZ(inboardZ));
    context.strokeRect(atX(sternX), top, atX(bowX) - atX(sternX), height);
  });
}

function paintDeckNumber(context: CanvasRenderingContext2D): void {
  const size = Math.round(px(DECK_NUMBER.heightM));
  context.save();
  context.translate(fromStern(DECK_NUMBER.fromSternM), atZ(0));
  // read from the stern, looking up the deck toward the bow
  context.rotate(Math.PI / 2);
  context.fillStyle = MARKING_COLOR;
  context.font = `800 ${size}px ${TYPEFACE_STACK}`;
  context.textAlign = "center";
  context.textBaseline = "middle";
  context.fillText(DECK_NUMBER.text, 0, 0);
  context.restore();
}
