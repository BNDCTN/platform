import * as THREE from "three";
import GameObject from "@/core/GameObject";
import type { CylinderState } from "@/game/logistics/model/Cylinder";
import { cylinderFacets, cylinderOutline } from "@/game/logistics/ui/cylinderShape";
import { outlineThrough } from "@/game/logistics/ui/facets";
import { STATE_COLORS } from "./CylinderField";
import type Logist from "./Logist";
import ScreenSizedSprite from "./ScreenSizedSprite";
import type { FloorPoint } from "./layout";
import { PLATE, PlateBox, SIGN_COLORS, TailPoints, paintPlate, signFont } from "./signPainting";

export interface CartSlotReading {
  state: CylinderState;
  pressureBar: number;
  /** 0 to 1 of a new cylinder's pressure. */
  fillShare: number;
}

/** At the game's 40 pixels to the meter the cart is 35 pixels wide: too small to hang a number over each cylinder. */
const CANVAS_PIXELS = { width: 186, height: 64 };
const CANVAS_MARGIN_PIXELS = 3;
const READOUT_PLATE = { heightPixels: 48, paddingPixels: 9 };
const CELL = {
  widthPixels: 27,
  cylinder: { widthPixels: 11, heightPixels: 27, topBelowPlateTopPixels: 4 },
  pressureFontPixels: 10,
  pressureBelowCylinderPixels: 8,
};
const FREE_SLOT = { dashPixels: [3, 2], outlinePixels: 1.5 };

/** Any higher and the plate reaches the signs of the doors across the corridor. */
const PLATE_OVER = { heightMeters: 2.1, northOfLogistMeters: 0.4 };
const PLATE_UNDER = { southOfLogistMeters: 1.1 };
const FADE_SECONDS = 0.18;
const BARELY_SHOWN = 0.01;

/**
 * Shown only while the logist stands at a rack: in the corridor a plate would cover the signs
 * by the doors.
 */
export default class CartReadout extends GameObject {
  private readonly picture = new ScreenSizedSprite(CANVAS_PIXELS.width, CANVAS_PIXELS.height);
  private isWanted = false;
  private shownShare = 0;
  private tail: TailPoints = "down";

  constructor(private readonly logist: Logist) {
    super();
  }

  public init(): void {
    this.trackTexture(this.picture.texture);
    this.track(this.picture.material);
    this.object3d.add(this.picture.sprite);
  }

  public update(deltaSeconds: number): void {
    const wanted = this.isWanted && this.logist.isStanding ? 1 : 0;
    const step = deltaSeconds / FADE_SECONDS;
    this.shownShare = THREE.MathUtils.clamp(
      this.shownShare + (wanted > this.shownShare ? step : -step),
      0,
      1
    );
    this.picture.material.opacity = this.shownShare;
    this.picture.sprite.visible = this.shownShare > BARELY_SHOWN;
  }

  /** The plate hangs on the far side of the logist from the rack in reach, so it never covers it. */
  public show(
    slots: ReadonlyArray<CartSlotReading | undefined>,
    rackInReach: FloorPoint | undefined,
    isSeenUpClose: boolean,
    viewportHeightPixels: number
  ): void {
    this.isWanted =
      isSeenUpClose && rackInReach !== undefined && slots.some((slot) => slot !== undefined);
    const { x, z } = this.logist.object3d.position;
    if (rackInReach) {
      // kept once the rack is out of reach, so the plate fades where it hung instead of jumping across
      this.tail = rackInReach.z < z ? "up" : "down";
    }
    const tail = this.tail;

    if (tail === "down") {
      this.picture.sprite.position.set(x, PLATE_OVER.heightMeters, z - PLATE_OVER.northOfLogistMeters);
    } else {
      this.picture.sprite.position.set(x, 0, z + PLATE_UNDER.southOfLogistMeters);
    }
    this.picture.pinAt(CANVAS_PIXELS.width / 2, tailTipFromTop(tail));
    this.picture.paint(`${tail}|${JSON.stringify(slots)}`, (context) =>
      paintReadout(context, slots, tail)
    );
    this.picture.fitTo(viewportHeightPixels);
  }
}

function tailTipFromTop(tail: TailPoints): number {
  return tail === "down"
    ? CANVAS_MARGIN_PIXELS + READOUT_PLATE.heightPixels + PLATE.tailHeightPixels
    : CANVAS_MARGIN_PIXELS;
}

function paintReadout(
  context: CanvasRenderingContext2D,
  slots: ReadonlyArray<CartSlotReading | undefined>,
  tail: TailPoints
): void {
  const plateWidth = slots.length * CELL.widthPixels + 2 * READOUT_PLATE.paddingPixels;
  const plate: PlateBox = {
    left: (CANVAS_PIXELS.width - plateWidth) / 2,
    top: CANVAS_MARGIN_PIXELS + (tail === "up" ? PLATE.tailHeightPixels : 0),
    width: plateWidth,
    height: READOUT_PLATE.heightPixels,
  };
  paintPlate(context, plate, tail, SIGN_COLORS.quiet);

  slots.forEach((slot, index) => {
    const centerX = plate.left + READOUT_PLATE.paddingPixels + (index + 0.5) * CELL.widthPixels;
    paintSlot(context, slot, centerX, plate.top + CELL.cylinder.topBelowPlateTopPixels);
  });
}

function paintSlot(
  context: CanvasRenderingContext2D,
  slot: CartSlotReading | undefined,
  centerX: number,
  top: number
): void {
  const { widthPixels: width, heightPixels: height } = CELL.cylinder;
  const box = { left: centerX - width / 2, top, width, height };

  if (!slot) {
    context.save();
    context.setLineDash(FREE_SLOT.dashPixels);
    context.lineWidth = FREE_SLOT.outlinePixels;
    context.strokeStyle = SIGN_COLORS.faint;
    context.stroke(new Path2D(cylinderOutline(box)));
    context.restore();
    return;
  }

  cylinderFacets(box, STATE_COLORS[slot.state], slot.fillShare).forEach(({ corners, fill }) => {
    context.fillStyle = fill;
    context.fill(new Path2D(outlineThrough(corners)));
  });

  context.font = signFont(CELL.pressureFontPixels);
  context.textAlign = "center";
  context.textBaseline = "middle";
  context.fillStyle = slot.state === "empty" ? SIGN_COLORS.quiet : SIGN_COLORS.ink;
  context.fillText(
    String(Math.round(slot.pressureBar)),
    centerX,
    top + height + CELL.pressureBelowCylinderPixels
  );
}
