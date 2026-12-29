import * as THREE from "three";
import { NOTICE_ICONS, readingOf } from "@/game/logistics/notices";
import type { Notice } from "@/game/logistics/notices";
import { STRINGS } from "@/game/logistics/strings";
import { element, setText } from "./dom";
import { icon } from "./icons";

export type ArrowTone = "calm" | "short" | "calling";

export interface ArrowTarget {
  id: string;
  name: string;
  /** Where the place's sign is pinned in the scene, so a badge shows exactly when that sign cannot be read. */
  at: Readonly<{ x: number; y: number; z: number }>;
  tone: ArrowTone;
  notices: readonly Notice[];
}

export interface ScreenRect {
  left: number;
  right: number;
  top: number;
  bottom: number;
}

interface ScreenPoint {
  x: number;
  y: number;
}

/** Which way a badge on the edge moves to get further into the screen. */
interface Inward {
  axis: "x" | "y";
  middle: ScreenPoint;
}

interface Placement {
  badge: Badge;
  at: ScreenPoint;
  /** From the middle of the screen toward the place, which is the way the pointer turns. */
  toward: ScreenPoint;
  inward: Inward;
}

/** Half a badge and a gap: this far in from the edge its name is never cut off, this far from a panel it never covers one. */
const BADGE_CLEARANCE_PIXELS = { x: 136, y: 44 };
/** A sign pinned nearer than this to the edge or to a panel is cut off by it, which counts as out of the picture. */
const SIGN_CUT_OFF_WITHIN_PIXELS = { x: 100, y: 56 };
/** Middle to middle between two badges on one edge: down a side they stack, along the top or bottom they stand in a row. */
const BADGES_APART_PIXELS = { x: 280, y: 52 };
const TONES: readonly ArrowTone[] = ["calm", "short", "calling"];

interface Badge {
  root: HTMLElement;
  pointer: HTMLElement;
  label: HTMLElement;
  chips: HTMLElement;
  shownNotices: string;
}

/**
 * For every location that is out of the picture, a badge on the edge of the
 * screen pointing the way to it and saying what it wants, as the sign by its
 * door would. These trail the scene by a frame, which is invisible on
 * something that only ever sits at the edge.
 */
export default class LocationArrows {
  private readonly root = element("div", "logi-arrows");
  private readonly badges = new Map<string, Badge>();
  private readonly projected = new THREE.Vector3();

  constructor() {
    document.body.append(this.root);
  }

  public setVisible(isVisible: boolean): void {
    this.root.hidden = !isVisible;
  }

  /** Returns the places that got a badge, whose signs in the scene would only repeat it half cut off. */
  public update(
    camera: THREE.Camera,
    viewportWidth: number,
    viewportHeight: number,
    targets: readonly ArrowTarget[],
    panelsToKeepClear: readonly ScreenRect[]
  ): ReadonlySet<string> {
    const blockers = panelsToKeepClear.map((panel) => grownBy(panel, BADGE_CLEARANCE_PIXELS));
    const signCoverers = panelsToKeepClear.map((panel) => grownBy(panel, SIGN_CUT_OFF_WITHIN_PIXELS));
    const widestInPicture = {
      x: 1 - (2 * SIGN_CUT_OFF_WITHIN_PIXELS.x) / viewportWidth,
      y: 1 - (2 * SIGN_CUT_OFF_WITHIN_PIXELS.y) / viewportHeight,
    };
    this.hideBadgesOfPlacesNoLongerPointedAt(targets);
    const badged = new Set<string>();
    const placements = targets.flatMap((target): Placement[] => {
      const badge = this.badgeFor(target);
      // a camera looking down from above never has the floor behind it, so the
      // projection cannot mirror
      const { x, y } = this.projected.copy(target.at).project(camera);
      const onScreen = { x: ((x + 1) * viewportWidth) / 2, y: ((1 - y) * viewportHeight) / 2 };

      const isInPicture =
        Math.abs(x) <= widestInPicture.x &&
        Math.abs(y) <= widestInPicture.y &&
        !signCoverers.some((panel) => isInside(panel, onScreen));
      badge.root.hidden = isInPicture;
      if (isInPicture) {
        return [];
      }
      badged.add(target.id);
      TONES.forEach((tone) => badge.root.classList.toggle(`is-${tone}`, tone === target.tone));
      setText(badge.label, target.name);
      showNotices(badge, target.notices);
      return [placedOnEdge(badge, x, y, viewportWidth, viewportHeight, blockers)];
    });
    spreadAlongEdges(placements, viewportWidth, viewportHeight);
    placements.forEach(show);
    return badged;
  }

  public dispose(): void {
    this.root.remove();
  }

  /** A badge outlives the shift it was made in, and the ramp's goes once no truck is due. */
  private hideBadgesOfPlacesNoLongerPointedAt(targets: readonly ArrowTarget[]): void {
    this.badges.forEach((badge, id) => {
      if (!targets.some((target) => target.id === id)) {
        badge.root.hidden = true;
      }
    });
  }

  private badgeFor(target: ArrowTarget): Badge {
    let badge = this.badges.get(target.id);
    if (!badge) {
      const pointer = element("span", "logi-arrow-pointer", icon("pointer"));
      const label = element("span", "logi-arrow-label", target.name);
      const chips = element("div", "logi-arrow-chips");
      badge = {
        root: element("div", "logi-arrow", pointer, element("div", "logi-arrow-what", label, chips)),
        pointer,
        label,
        chips,
        shownNotices: "",
      };
      this.badges.set(target.id, badge);
      this.root.append(badge.root);
    }
    return badge;
  }
}

/**
 * `x` and `y` are in the camera's -1 to 1 picture, y up. The badge is slid from
 * the middle of the screen along the ray to them until it meets the edge
 * margin. One that lands on a panel there steps straight in from its edge;
 * one whose place is in the picture but under a panel leaves the panel by
 * its nearest side, so it stays next to the place it speaks for.
 */
function placedOnEdge(
  badge: Badge,
  x: number,
  y: number,
  viewportWidth: number,
  viewportHeight: number,
  blockers: readonly ScreenRect[]
): Placement {
  const middle = { x: viewportWidth / 2, y: viewportHeight / 2 };
  const toward = { x: (x * viewportWidth) / 2, y: (-y * viewportHeight) / 2 };
  const shareToSideEdge = (middle.x - BADGE_CLEARANCE_PIXELS.x) / Math.max(Math.abs(toward.x), 1);
  const shareToTopOrBottom = (middle.y - BADGE_CLEARANCE_PIXELS.y) / Math.max(Math.abs(toward.y), 1);
  const share = Math.min(shareToSideEdge, shareToTopOrBottom, 1);
  const onEdge = { x: middle.x + toward.x * share, y: middle.y + toward.y * share };
  const inward: Inward = {
    axis: shareToSideEdge <= shareToTopOrBottom ? "x" : "y",
    middle,
  };
  const isPlaceInPicture = share === 1;
  const at = blockers.reduce(
    (point, blocker) =>
      isPlaceInPicture
        ? steppedOutNearest(blocker, point, viewportWidth, viewportHeight)
        : steppedIn(blocker, point, inward),
    onEdge
  );
  return { badge, at, toward, inward };
}

/**
 * Signs hang by doors, and the doors stand in two rows along one corridor, so
 * several places are often the same way off and their badges land on one
 * spot. Those sharing an edge are moved apart along it, kept in the order
 * they lie in.
 */
function spreadAlongEdges(
  placements: readonly Placement[],
  viewportWidth: number,
  viewportHeight: number
): void {
  const edgeOf = ({ at, inward }: Placement): string =>
    `${inward.axis}${at[inward.axis] > inward.middle[inward.axis] ? "+" : "-"}`;
  new Set(placements.map(edgeOf)).forEach((edge) => {
    const sharing = placements.filter((placement) => edgeOf(placement) === edge);
    const along = sharing[0].inward.axis === "x" ? "y" : "x";
    const furthest =
      (along === "x" ? viewportWidth : viewportHeight) - BADGE_CLEARANCE_PIXELS[along];
    sharing.sort((a, b) => a.at[along] - b.at[along]);

    sharing.forEach((placement, index) => {
      const nearest = index === 0 ? BADGE_CLEARANCE_PIXELS[along] : sharing[index - 1].at[along] + BADGES_APART_PIXELS[along];
      placement.at[along] = Math.max(placement.at[along], nearest);
    });
    [...sharing].reverse().forEach((placement, index, fromLast) => {
      const limit = index === 0 ? furthest : fromLast[index - 1].at[along] - BADGES_APART_PIXELS[along];
      placement.at[along] = Math.min(placement.at[along], limit);
    });
  });
}

function show({ badge, at, toward }: Placement): void {
  badge.root.style.transform = `translate(${at.x.toFixed(0)}px, ${at.y.toFixed(0)}px) translate(-50%, -50%)`;
  badge.pointer.style.transform = `rotate(${Math.atan2(toward.y, toward.x).toFixed(3)}rad)`;
}

function showNotices(badge: Badge, notices: readonly Notice[]): void {
  const reading = readingOf(notices);
  if (reading === badge.shownNotices) {
    return;
  }
  badge.shownNotices = reading;
  badge.chips.replaceChildren(...notices.map(chip));
}

function chip(notice: Notice): HTMLElement {
  return element(
    "span",
    `logi-chip is-${notice.kind}${notice.isUrgent ? " is-urgent" : ""}`,
    element("span", "logi-chip-badge", icon(NOTICE_ICONS[notice.kind])),
    notice.quantity > 1 ? element("b", "logi-chip-count", STRINGS.orders.quantity(notice.quantity)) : "",
    notice.time ? element("span", "logi-chip-time", notice.time) : ""
  );
}

function grownBy(panel: ScreenRect, pixels: ScreenPoint): ScreenRect {
  return {
    left: panel.left - pixels.x,
    right: panel.right + pixels.x,
    top: panel.top - pixels.y,
    bottom: panel.bottom + pixels.y,
  };
}

function isInside(rect: ScreenRect, point: ScreenPoint): boolean {
  return point.x > rect.left && point.x < rect.right && point.y > rect.top && point.y < rect.bottom;
}

/** A point inside the rectangle leaves it by the side that faces the middle of the screen; any other point stays. */
function steppedIn(rect: ScreenRect, point: ScreenPoint, inward: Inward): ScreenPoint {
  if (!isInside(rect, point)) {
    return point;
  }
  return inward.axis === "x"
    ? { x: point.x > inward.middle.x ? rect.left : rect.right, y: point.y }
    : { x: point.x, y: point.y > inward.middle.y ? rect.top : rect.bottom };
}

/** Out by whichever side of the rectangle is the shortest step that still lands on the screen. */
function steppedOutNearest(
  rect: ScreenRect,
  point: ScreenPoint,
  viewportWidth: number,
  viewportHeight: number
): ScreenPoint {
  if (!isInside(rect, point)) {
    return point;
  }
  const exits: ScreenPoint[] = [
    { x: rect.left, y: point.y },
    { x: rect.right, y: point.y },
    { x: point.x, y: rect.top },
    { x: point.x, y: rect.bottom },
  ];
  const isOnScreen = ({ x, y }: ScreenPoint): boolean =>
    x >= BADGE_CLEARANCE_PIXELS.x &&
    x <= viewportWidth - BADGE_CLEARANCE_PIXELS.x &&
    y >= BADGE_CLEARANCE_PIXELS.y &&
    y <= viewportHeight - BADGE_CLEARANCE_PIXELS.y;
  const stepTo = (exit: ScreenPoint): number => Math.hypot(exit.x - point.x, exit.y - point.y);
  const reachable = exits.filter(isOnScreen);
  return reachable.length === 0
    ? point
    : reachable.reduce((nearest, exit) => (stepTo(exit) < stepTo(nearest) ? exit : nearest));
}
