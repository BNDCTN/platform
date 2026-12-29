import { ICON_BOX_PIXELS, ICON_FILL_RULE, iconOutline } from "@/game/logistics/ui/icons";
import type { IconName } from "@/game/logistics/ui/icons";
import { TYPEFACE_STACK } from "@/game/logistics/ui/typeface";

/** The same faces, ink and type as the pale slabs at the edges of the screen. */
export const SIGN_COLORS = {
  face: "#eef3f5",
  litFace: "#ffffff",
  ink: "#14222d",
  quiet: "#566a79",
  faint: "rgba(20, 34, 45, 0.16)",
  alarm: "#d9534f",
};

export const PLATE = {
  /** The upper left and lower right corners are cut this deep, the other two only nicked. */
  cutPixels: 9,
  nickPixels: 3,
  tailHalfWidthPixels: 7,
  tailHeightPixels: 8,
  /** The side face shows this far below the plate, which is what lifts it off the floor. */
  sideFacePixels: 4,
  /** The left part of the face catches the light, up to this share of the plate's width. */
  litShare: 0.3,
  /** How far the edge of the lit part leans over the height of the plate, as on the slabs of the HUD. */
  litLeanPerHeight: 0.4,
};

/** Which way the tail leaves the plate: down from a plate standing over its point, up from one hanging under it. */
export type TailPoints = "down" | "up";

const BADGE_CUT_SHARE = 0.26;

export interface PlateBox {
  left: number;
  top: number;
  width: number;
  height: number;
}

export function signFont(sizePixels: number): string {
  return `800 ${sizePixels}px ${TYPEFACE_STACK}`;
}

/**
 * A slab with two corners cut and a tail from the middle of one long edge. Its
 * side face, which shows under it, takes the color that says how pressing
 * the plate is.
 */
export function paintPlate(
  context: CanvasRenderingContext2D,
  plate: PlateBox,
  tail: TailPoints,
  sideColor: string
): void {
  const outline = plateOutline(plate, tail);
  context.save();
  context.translate(0, PLATE.sideFacePixels);
  context.fillStyle = sideColor;
  context.fill(outline);
  context.restore();

  context.fillStyle = SIGN_COLORS.face;
  context.fill(outline);

  const litUntil = plate.left + plate.width * PLATE.litShare;
  const lean = (plate.height * PLATE.litLeanPerHeight) / 2;
  const reachesPastTail = PLATE.tailHeightPixels;
  const lit = new Path2D();
  lit.moveTo(plate.left, plate.top - reachesPastTail);
  lit.lineTo(litUntil + lean, plate.top - reachesPastTail);
  lit.lineTo(litUntil - lean, plate.top + plate.height + reachesPastTail);
  lit.lineTo(plate.left, plate.top + plate.height + reachesPastTail);
  context.save();
  context.clip(outline);
  context.fillStyle = SIGN_COLORS.litFace;
  context.fill(lit);
  context.restore();
}

export function paintIcon(
  context: CanvasRenderingContext2D,
  name: IconName,
  centerX: number,
  centerY: number,
  sizePixels: number,
  color: string
): void {
  const scale = sizePixels / ICON_BOX_PIXELS;
  context.save();
  context.translate(centerX - sizePixels / 2, centerY - sizePixels / 2);
  context.scale(scale, scale);
  context.fillStyle = color;
  context.fill(iconOutline(name), ICON_FILL_RULE);
  context.restore();
}

/** A square with the same two corners cut as the plate it sits on. */
export function paintBadge(
  context: CanvasRenderingContext2D,
  centerX: number,
  centerY: number,
  sizePixels: number,
  color: string
): void {
  const half = sizePixels / 2;
  const cut = sizePixels * BADGE_CUT_SHARE;
  context.beginPath();
  context.moveTo(centerX - half + cut, centerY - half);
  context.lineTo(centerX + half, centerY - half);
  context.lineTo(centerX + half, centerY + half - cut);
  context.lineTo(centerX + half - cut, centerY + half);
  context.lineTo(centerX - half, centerY + half);
  context.lineTo(centerX - half, centerY - half + cut);
  context.closePath();
  context.fillStyle = color;
  context.fill();
}

function plateOutline(plate: PlateBox, tail: TailPoints): Path2D {
  const { left, top, width, height } = plate;
  const right = left + width;
  const bottom = top + height;
  const middle = left + width / 2;
  const { cutPixels: cut, nickPixels: nick } = PLATE;
  const { tailHalfWidthPixels: halfTail, tailHeightPixels: tailHeight } = PLATE;

  const outline = new Path2D();
  outline.moveTo(left + cut, top);
  if (tail === "up") {
    outline.lineTo(middle - halfTail, top);
    outline.lineTo(middle, top - tailHeight);
    outline.lineTo(middle + halfTail, top);
  }
  outline.lineTo(right - nick, top);
  outline.lineTo(right, top + nick);
  outline.lineTo(right, bottom - cut);
  outline.lineTo(right - cut, bottom);
  if (tail === "down") {
    outline.lineTo(middle + halfTail, bottom);
    outline.lineTo(middle, bottom + tailHeight);
    outline.lineTo(middle - halfTail, bottom);
  }
  outline.lineTo(left + nick, bottom);
  outline.lineTo(left, bottom - nick);
  outline.lineTo(left, top + cut);
  outline.closePath();
  return outline;
}
