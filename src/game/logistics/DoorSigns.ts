import * as THREE from "three";
import GameObject from "@/core/GameObject";
import type FloorClock from "./FloorClock";
import { LAMP_TOP_METERS, lampPointBeside } from "./ReaderLamps";
import ScreenSizedSprite from "./ScreenSizedSprite";
import { WALL } from "./constants";
import { Door, ROOMS, centerOf } from "./layout";
import { NOTICE_ICONS, Notice, NoticeKind, readingOf } from "./notices";
import {
  PLATE,
  PlateBox,
  SIGN_COLORS,
  TailPoints,
  paintBadge,
  paintIcon,
  paintPlate,
  signFont,
} from "./signPainting";

export interface SignPlace {
  id: string;
  /** The point the sign's tail touches. */
  at: Readonly<{ x: number; y: number; z: number }>;
  /** Whether the plate stands over that point on screen or hangs under it. */
  plate: "over" | "under";
}

const CLEAR_OF_LAMP_METERS = 0.1;

/** Room for a call, a delivery and a collection side by side, each with its count. */
const CANVAS_PIXELS = { width: 208, height: 50 };
const CANVAS_MARGIN_PIXELS = 3;
const SIGN_PLATE = { heightPixels: 34, paddingPixels: 8, betweenChipsPixels: 9 };
const CHIP = {
  badgeDiameterPixels: 22,
  badgeCenterBelowPlateTopPixels: 15.5,
  iconPixels: 14,
  timeFontPixels: 13,
  timeAfterBadgePixels: 5,
  countDiameterPixels: 13,
  countFontPixels: 9,
  /** From the badge's center to the count's, toward the badge's upper right. */
  countOffsetPixels: 8,
  /** How far the count sticks out past the badge it sits on. */
  countOverhangPixels: 3,
  deadlineBarBelowPlateTopPixels: 28,
  deadlineBarHeightPixels: 3,
};
const KIND_COLORS: Record<NoticeKind, string> = {
  call: "#ef7d2d",
  deliver: "#45b06c",
  collect: "#8d98a1",
  truckComing: "#8d98a1",
  truckWaiting: SIGN_COLORS.ink,
};
const WHITE = "#ffffff";

const POP_SECONDS = 0.3;
const POPS_FROM_MAGNIFICATION = 0.6;
/** The usual "back" easing: it runs a tenth past the end before settling. */
const POP_OVERSHOOT = 1.70158;
/** A pressing sign breathes about once a second, in step with the lamp beside it. */
const URGENT_PULSES_PER_SECOND = 1.1;
const URGENT_SWELL = 0.08;

interface Sign {
  picture: ScreenSizedSprite;
  tail: TailPoints;
  shownKinds: string;
  isUrgent: boolean;
  secondsSincePopped: number;
}

interface ChipLayout {
  notice: Notice;
  color: string;
  widthPixels: number;
}

/**
 * What a place wants, hung by its door where the reader lamp is: an icon for
 * each kind of order with its count and the time left. The order list that
 * used to say this at the edge of the screen is gone, so the floor itself is
 * where the player looks.
 */
export default class DoorSigns extends GameObject {
  private readonly signs = new Map<string, Sign>();
  private pulseSeconds = 0;

  constructor(
    private readonly places: readonly SignPlace[],
    private readonly clock: FloorClock
  ) {
    super();
  }

  public init(): void {
    this.places.forEach((place) => {
      const picture = new ScreenSizedSprite(CANVAS_PIXELS.width, CANVAS_PIXELS.height);
      this.trackTexture(picture.texture);
      this.track(picture.material);
      const tail: TailPoints = place.plate === "over" ? "down" : "up";
      picture.pinAt(CANVAS_PIXELS.width / 2, tailTipFromTop(tail));
      picture.sprite.position.set(place.at.x, place.at.y, place.at.z);
      this.object3d.add(picture.sprite);
      this.signs.set(place.id, {
        picture,
        tail,
        shownKinds: "",
        isUrgent: false,
        secondsSincePopped: POP_SECONDS,
      });
    });
  }

  public update(deltaSeconds: number): void {
    if (this.clock.isStopped) {
      return;
    }
    this.pulseSeconds += deltaSeconds;
    this.signs.forEach((sign) => {
      sign.secondsSincePopped = Math.min(POP_SECONDS, sign.secondsSincePopped + deltaSeconds);
    });
  }

  /**
   * A place with nothing wanted shows no sign at all, and neither does one
   * whose badge on the edge of the screen is already saying it.
   */
  public show(
    noticesOf: ReadonlyMap<string, readonly Notice[]>,
    saidByBadges: ReadonlySet<string>,
    viewportHeightPixels: number
  ): void {
    const swell =
      URGENT_SWELL *
      (0.5 + 0.5 * Math.sin(this.pulseSeconds * URGENT_PULSES_PER_SECOND * Math.PI * 2));

    this.signs.forEach((sign, placeId) => {
      const notices = noticesOf.get(placeId) ?? [];
      const kinds = notices.map((notice) => notice.kind).join();
      if (kinds !== sign.shownKinds) {
        sign.shownKinds = kinds;
        sign.secondsSincePopped = 0;
      }
      sign.isUrgent = notices.some((notice) => notice.isUrgent);
      const isShown = notices.length > 0 && !saidByBadges.has(placeId);
      sign.picture.sprite.visible = isShown;
      if (!isShown) {
        return;
      }
      sign.picture.paint(readingOf(notices), (context) => paintSign(context, notices, sign.tail));
      sign.picture.fitTo(
        viewportHeightPixels,
        poppedTo(sign.secondsSincePopped / POP_SECONDS) * (sign.isUrgent ? 1 + swell : 1)
      );
    });
  }
}

/**
 * By the lamp, on the side of the wall the room is on, so the sign lies over
 * its own room and the corridor in front of the door stays clear. The rack
 * stands on the other side of the doorway.
 */
export function signPlaceBeside(door: Door): SignPlace {
  const lamp = lampPointBeside(door);
  const roomIsSouthOfItsDoor =
    door.wallRunsAlong === "x" && centerOf(ROOMS[door.leadsTo]).z > door.z;
  return roomIsSouthOfItsDoor
    ? {
        id: door.leadsTo,
        at: { x: lamp.x, y: 0, z: door.z + WALL.thicknessMeters / 2 + CLEAR_OF_LAMP_METERS },
        plate: "under",
      }
    : {
        id: door.leadsTo,
        at: { x: lamp.x, y: LAMP_TOP_METERS + CLEAR_OF_LAMP_METERS, z: lamp.z },
        plate: "over",
      };
}

function tailTipFromTop(tail: TailPoints): number {
  return tail === "down"
    ? CANVAS_MARGIN_PIXELS + SIGN_PLATE.heightPixels + PLATE.tailHeightPixels
    : CANVAS_MARGIN_PIXELS;
}

/** 0 to 1 through the pop: from small, a little past full size, back to it. */
function poppedTo(progress: number): number {
  const fromEnd = progress - 1;
  const eased = 1 + (POP_OVERSHOOT + 1) * fromEnd ** 3 + POP_OVERSHOOT * fromEnd ** 2;
  return THREE.MathUtils.lerp(POPS_FROM_MAGNIFICATION, 1, eased);
}

function paintSign(
  context: CanvasRenderingContext2D,
  notices: readonly Notice[],
  tail: TailPoints
): void {
  const chips = notices.map((notice) => layOutChip(context, notice));
  const contentWidth =
    chips.reduce((width, chip) => width + chip.widthPixels, 0) +
    SIGN_PLATE.betweenChipsPixels * (chips.length - 1);
  const plateWidth = contentWidth + 2 * SIGN_PLATE.paddingPixels;
  const plate: PlateBox = {
    left: (CANVAS_PIXELS.width - plateWidth) / 2,
    top: CANVAS_MARGIN_PIXELS + (tail === "up" ? PLATE.tailHeightPixels : 0),
    width: plateWidth,
    height: SIGN_PLATE.heightPixels,
  };
  const mostPressing = chips.find((chip) => chip.notice.isUrgent) ?? chips[0];
  paintPlate(context, plate, tail, mostPressing.color);

  let left = plate.left + SIGN_PLATE.paddingPixels;
  chips.forEach((chip) => {
    paintChip(context, chip, left, plate.top);
    left += chip.widthPixels + SIGN_PLATE.betweenChipsPixels;
  });
}

function layOutChip(context: CanvasRenderingContext2D, notice: Notice): ChipLayout {
  context.font = signFont(CHIP.timeFontPixels);
  // measured with every digit as the widest one, so the plate does not twitch as the seconds change
  const timeWidth = notice.time
    ? CHIP.timeAfterBadgePixels + context.measureText(notice.time.replace(/\d/g, "0")).width
    : 0;
  const countOverhang = notice.quantity > 1 && !notice.time ? CHIP.countOverhangPixels : 0;
  return {
    notice,
    color: notice.isUrgent ? SIGN_COLORS.alarm : KIND_COLORS[notice.kind],
    widthPixels: CHIP.badgeDiameterPixels + timeWidth + countOverhang,
  };
}

function paintChip(
  context: CanvasRenderingContext2D,
  { notice, color, widthPixels }: ChipLayout,
  left: number,
  plateTop: number
): void {
  const badgeCenterX = left + CHIP.badgeDiameterPixels / 2;
  const badgeCenterY = plateTop + CHIP.badgeCenterBelowPlateTopPixels;
  paintBadge(context, badgeCenterX, badgeCenterY, CHIP.badgeDiameterPixels, color);
  paintIcon(context, NOTICE_ICONS[notice.kind], badgeCenterX, badgeCenterY, CHIP.iconPixels, WHITE);

  if (notice.quantity > 1) {
    paintCount(
      context,
      notice.quantity,
      badgeCenterX + CHIP.countOffsetPixels,
      badgeCenterY - CHIP.countOffsetPixels
    );
  }
  if (notice.time) {
    context.font = signFont(CHIP.timeFontPixels);
    context.textAlign = "left";
    context.textBaseline = "middle";
    context.fillStyle = notice.isUrgent ? SIGN_COLORS.alarm : SIGN_COLORS.ink;
    context.fillText(
      notice.time,
      left + CHIP.badgeDiameterPixels + CHIP.timeAfterBadgePixels,
      badgeCenterY
    );
  }
  if (notice.shareOfTimeLeft !== undefined) {
    paintDeadlineBar(context, left, plateTop, widthPixels, notice.shareOfTimeLeft, color);
  }
}

function paintCount(
  context: CanvasRenderingContext2D,
  quantity: number,
  centerX: number,
  centerY: number
): void {
  paintBadge(context, centerX, centerY, CHIP.countDiameterPixels, SIGN_COLORS.ink);
  context.font = signFont(CHIP.countFontPixels);
  context.textAlign = "center";
  context.textBaseline = "middle";
  context.fillStyle = WHITE;
  context.fillText(String(quantity), centerX, centerY);
}

/** The time allowed, running out from the right, under the chip it belongs to. */
function paintDeadlineBar(
  context: CanvasRenderingContext2D,
  left: number,
  plateTop: number,
  widthPixels: number,
  shareOfTimeLeft: number,
  color: string
): void {
  const top = plateTop + CHIP.deadlineBarBelowPlateTopPixels;
  context.fillStyle = SIGN_COLORS.faint;
  context.fillRect(left, top, widthPixels, CHIP.deadlineBarHeightPixels);
  context.fillStyle = color;
  context.fillRect(left, top, widthPixels * shareOfTimeLeft, CHIP.deadlineBarHeightPixels);
}
