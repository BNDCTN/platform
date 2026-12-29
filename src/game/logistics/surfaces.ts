import * as THREE from "three";
import { Random, between, seededRandom } from "@/core/seededRandom";
import type { Rect } from "./layout";

/**
 * Floor and ground finishes, painted on a canvas at load. Every finish is a
 * pattern of near-white grays: the hue comes from the color of the patch it
 * is laid on, so one tile pattern serves a green ward and a pink one.
 */
export type Finish = "tiles" | "slabs" | "concrete" | "asphalt" | "grass" | "paving" | "zebra";

interface FinishRecipe {
  /** One copy of the pattern covers a square this wide. */
  repeatMeters: number;
  paint: (context: CanvasRenderingContext2D, random: Random) => void;
}

const CANVAS_PIXELS = 256;
/** Sharpens a floor seen at a slant; three clamps it to what the card supports. */
const ANISOTROPY = 8;
const TEXTURE_SEED = 1907;

const gray = (lightness: number, alpha = 1): string => {
  const level = Math.round(THREE.MathUtils.clamp(lightness, 0, 1) * 255);
  return `rgba(${level}, ${level}, ${level}, ${alpha})`;
};

/** Square tiles, each a shade of its own, with a darker joint between them. */
function paintGrid(
  context: CanvasRenderingContext2D,
  random: Random,
  tilesAcross: number,
  shades: readonly [number, number],
  jointLightness: number
): void {
  const tilePixels = CANVAS_PIXELS / tilesAcross;
  for (let row = 0; row < tilesAcross; row += 1) {
    for (let column = 0; column < tilesAcross; column += 1) {
      context.fillStyle = gray(between(random, ...shades));
      context.fillRect(column * tilePixels, row * tilePixels, tilePixels, tilePixels);
    }
  }
  context.fillStyle = gray(jointLightness);
  for (let line = 0; line < tilesAcross; line += 1) {
    context.fillRect(line * tilePixels, 0, 2, CANVAS_PIXELS);
    context.fillRect(0, line * tilePixels, CANVAS_PIXELS, 2);
  }
}

function speckle(
  context: CanvasRenderingContext2D,
  random: Random,
  count: number,
  largestPixels: number,
  strength: number
): void {
  for (let grain = 0; grain < count; grain += 1) {
    context.fillStyle = gray(random() < 0.5 ? 0 : 1, between(random, 0.2, 1) * strength);
    const size = between(random, 1, largestPixels);
    context.fillRect(random() * CANVAS_PIXELS, random() * CANVAS_PIXELS, size, size);
  }
}

/** Soft patches of light and dark, drawn again at the far edge wherever one crosses it, so the pattern tiles. */
function mottle(
  context: CanvasRenderingContext2D,
  random: Random,
  count: number,
  radiusPixels: readonly [number, number],
  strength: number
): void {
  const wraps = [-CANVAS_PIXELS, 0, CANVAS_PIXELS];
  for (let patch = 0; patch < count; patch += 1) {
    const x = random() * CANVAS_PIXELS;
    const y = random() * CANVAS_PIXELS;
    const radius = between(random, ...radiusPixels);
    const lightness = random() < 0.5 ? 0 : 1;
    const alpha = between(random, 0.3, 1) * strength;
    wraps.forEach((shiftX) =>
      wraps.forEach((shiftY) => {
        const fade = context.createRadialGradient(x + shiftX, y + shiftY, 0, x + shiftX, y + shiftY, radius);
        fade.addColorStop(0, gray(lightness, alpha));
        fade.addColorStop(1, gray(lightness, 0));
        context.fillStyle = fade;
        context.fillRect(x + shiftX - radius, y + shiftY - radius, radius * 2, radius * 2);
      })
    );
  }
}

function fill(context: CanvasRenderingContext2D, lightness: number): void {
  context.fillStyle = gray(lightness);
  context.fillRect(0, 0, CANVAS_PIXELS, CANVAS_PIXELS);
}

const RECIPES: Record<Finish, FinishRecipe> = {
  tiles: {
    repeatMeters: 2.4,
    paint: (context, random) => {
      paintGrid(context, random, 4, [0.9, 1], 0.8);
      speckle(context, random, 500, 2, 0.05);
    },
  },
  slabs: {
    repeatMeters: 2.4,
    paint: (context, random) => {
      paintGrid(context, random, 2, [0.93, 1], 0.82);
      speckle(context, random, 700, 2, 0.05);
    },
  },
  concrete: {
    repeatMeters: 4,
    paint: (context, random) => {
      fill(context, 0.94);
      mottle(context, random, 26, [20, 70], 0.07);
      speckle(context, random, 2200, 2, 0.08);
      context.fillStyle = gray(0.8);
      context.fillRect(0, 0, CANVAS_PIXELS, 2);
      context.fillRect(0, 0, 2, CANVAS_PIXELS);
    },
  },
  asphalt: {
    repeatMeters: 5,
    paint: (context, random) => {
      fill(context, 0.9);
      mottle(context, random, 30, [16, 60], 0.08);
      speckle(context, random, 5000, 2, 0.16);
    },
  },
  grass: {
    repeatMeters: 9,
    paint: (context, random) => {
      fill(context, 0.9);
      mottle(context, random, 70, [10, 46], 0.13);
      speckle(context, random, 3500, 3, 0.07);
    },
  },
  /** Paving stones in a running bond. */
  paving: {
    repeatMeters: 2,
    paint: (context, random) => {
      fill(context, 0.8);
      const courses = 8;
      const coursePixels = CANVAS_PIXELS / courses;
      const stonePixels = CANVAS_PIXELS / 4;
      for (let course = 0; course < courses; course += 1) {
        const shift = course % 2 === 0 ? 0 : stonePixels / 2;
        for (let stone = -1; stone < 4; stone += 1) {
          context.fillStyle = gray(between(random, 0.9, 1));
          context.fillRect(
            stone * stonePixels + shift + 1,
            course * coursePixels + 1,
            stonePixels - 2,
            coursePixels - 2
          );
        }
      }
      speckle(context, random, 600, 2, 0.06);
    },
  },
  /** Slanted bars, white on the patch's own color: keep clear. */
  zebra: {
    repeatMeters: 1.2,
    paint: (context) => {
      fill(context, 0.42);
      context.fillStyle = gray(1);
      const barPixels = CANVAS_PIXELS / 4;
      for (let bar = -4; bar < 8; bar += 2) {
        context.beginPath();
        context.moveTo(bar * barPixels, CANVAS_PIXELS);
        context.lineTo((bar + 1) * barPixels, CANVAS_PIXELS);
        context.lineTo((bar + 1) * barPixels + CANVAS_PIXELS, 0);
        context.lineTo(bar * barPixels + CANVAS_PIXELS, 0);
        context.fill();
      }
    },
  },
};

/** The caller owns the texture and disposes of it. */
export function finishTexture(finish: Finish): THREE.CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = CANVAS_PIXELS;
  canvas.height = CANVAS_PIXELS;
  const context = canvas.getContext("2d");
  if (context) {
    RECIPES[finish].paint(context, seededRandom(TEXTURE_SEED));
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.anisotropy = ANISOTROPY;
  return texture;
}

export interface Patch {
  rect: Rect;
  color: number;
  /** Height of the patch above the floor of the rooms; negative for ground outside. */
  y?: number;
}

/**
 * Flat patches as one geometry, their texture coordinates in world meters, so
 * a finish runs unbroken from one patch to the next.
 */
export function patchGeometry(patches: readonly Patch[], finish: Finish): THREE.BufferGeometry {
  const { repeatMeters } = RECIPES[finish];
  const positions: number[] = [];
  const coordinates: number[] = [];
  const colors: number[] = [];
  const normals: number[] = [];
  const color = new THREE.Color();

  patches.forEach(({ rect, color: hex, y = 0 }) => {
    color.setHex(hex);
    const corners: ReadonlyArray<readonly [number, number]> = [
      [rect.minX, rect.minZ],
      [rect.minX, rect.maxZ],
      [rect.maxX, rect.maxZ],
      [rect.minX, rect.minZ],
      [rect.maxX, rect.maxZ],
      [rect.maxX, rect.minZ],
    ];
    corners.forEach(([x, z]) => {
      positions.push(x, y, z);
      coordinates.push(x / repeatMeters, z / repeatMeters);
      colors.push(color.r, color.g, color.b);
      normals.push(0, 1, 0);
    });
  });

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute("uv", new THREE.Float32BufferAttribute(coordinates, 2));
  geometry.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
  geometry.setAttribute("normal", new THREE.Float32BufferAttribute(normals, 3));
  return geometry;
}
