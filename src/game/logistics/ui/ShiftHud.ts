import type { CylinderTally } from "@/game/logistics/model/ShiftModel";
import type { ShiftReport } from "@/game/logistics/model/scoring";
import { STRINGS, clockTime } from "@/game/logistics/strings";
import { cylinderGauge } from "./cylinderGauge";
import type { GaugeKind } from "./cylinderGauge";
import { element, setText } from "./dom";
import { star } from "./pictures";

export interface HintKey {
  key: string;
  action: string;
  /** Why the key would do nothing right now; absent when it would act. */
  obstacle?: string;
}

export type ScoreSoFar = Pick<ShiftReport, "total" | "stars" | "pointsToNextStar">;

/** A line under the keys: a key and what it does, or a remark with no key. */
export interface HintNote {
  key?: string;
  text: string;
}

export interface HintView {
  place: string;
  keys: readonly HintKey[];
  /** 0 to 1 through the handling of one cylinder. */
  progress: number;
}

/** The cylinder drawn on each tile: its color says the state, its level only illustrates it. */
const TALLY_TILES: ReadonlyArray<{ tile: keyof CylinderTally; gauge: GaugeKind; level: number }> = [
  { tile: "total", gauge: "any", level: 1 },
  { tile: "full", gauge: "full", level: 1 },
  { tile: "inUse", gauge: "inUse", level: 0.55 },
  { tile: "empty", gauge: "empty", level: 0.08 },
];
const MOST_STARS = 3;
const BANNER_SECONDS = 3.2;
/** The shift's bar is redrawn in steps of half a percent: finer than a pixel of it, and far rarer than every frame. */
const SHIFT_BAR_STEPS = 200;
/** The last part of the shift, when the bar turns to the alarm color. */
const SHIFT_ENDING_SHARE = 0.15;

/**
 * The little that stays pinned to the edges of the screen during a shift: the
 * count of cylinders, the clock, the score and what the keys would do here.
 * What each place wants is said on the floor, by its door. This is handed
 * finished text and draws it; what the text says is decided by the session.
 */
export default class ShiftHud {
  private readonly root = element("div", "logi-hud");
  private readonly tallyValues = new Map<keyof CylinderTally, HTMLElement>();
  private readonly clock = element("div", "logi-clock-time");
  private readonly score = element("div", "logi-score-points");
  private readonly scoreOutlook = element("div", "logi-score-outlook");
  private readonly clockPanel = element("div", "logi-clock logi-slab");
  private readonly scoreStars = Array.from({ length: MOST_STARS }, () => star());
  private readonly hint = element("div", "logi-hint logi-slab");
  private readonly banner = element("div", "logi-banner");

  private readonly panels: readonly HTMLElement[];
  /** Kept until a panel is redrawn or the window is resized: measuring forces a layout. */
  private measuredPanels?: { viewport: string; rects: readonly DOMRect[] };

  private bannerSecondsLeft = 0;
  private drawnHint = "";
  private drawnShiftBarStep = -1;

  constructor() {
    this.panels = [
      this.buildTally(),
      this.clockPanel,
      element(
        "div",
        "logi-score logi-slab",
        element("div", "logi-score-stars", ...this.scoreStars),
        element("div", "logi-score-count", this.score, this.scoreOutlook)
      ),
      element("div", "logi-bottom", this.hint),
    ];
    this.clockPanel.append(
      this.clock,
      element("div", "logi-clock-shift"),
      element("div", "logi-clock-label", STRINGS.clock.untilShiftEnds)
    );
    this.root.append(...this.panels, this.banner);
    this.setVisible(false);
    document.body.append(this.root);
  }

  public setVisible(isVisible: boolean): void {
    this.root.hidden = !isVisible;
    this.measuredPanels = undefined;
  }

  /** Where the panels sit on screen, for whatever must not be drawn over them. */
  public panelRects(): readonly DOMRect[] {
    const viewport = `${window.innerWidth}x${window.innerHeight}`;
    if (this.measuredPanels?.viewport !== viewport) {
      this.measuredPanels = {
        viewport,
        rects: this.panels.map((panel) => panel.getBoundingClientRect()),
      };
    }
    return this.measuredPanels.rects;
  }

  public update(deltaSeconds: number): void {
    if (this.bannerSecondsLeft <= 0) {
      return;
    }
    this.bannerSecondsLeft -= deltaSeconds;
    this.banner.classList.toggle("is-shown", this.bannerSecondsLeft > 0);
  }

  public showBanner(text: string): void {
    this.banner.textContent = text;
    this.bannerSecondsLeft = BANNER_SECONDS;
    this.banner.classList.add("is-shown");
  }

  public setTally(tally: CylinderTally): void {
    this.tallyValues.forEach((value, tile) => setText(value, String(tally[tile])));
  }

  /** The time left, and the share of the shift it is, 0 to 1, for the bar under it. */
  public setClock(secondsLeft: number, shareOfShiftLeft: number): void {
    setText(this.clock, clockTime(secondsLeft));
    const step = Math.ceil(shareOfShiftLeft * SHIFT_BAR_STEPS);
    if (step !== this.drawnShiftBarStep) {
      this.drawnShiftBarStep = step;
      this.clockPanel.style.setProperty("--left", (step / SHIFT_BAR_STEPS).toFixed(3));
      this.clockPanel.classList.toggle("is-ending", shareOfShiftLeft <= SHIFT_ENDING_SHARE);
    }
  }

  public setScore({ total, stars, pointsToNextStar }: ScoreSoFar): void {
    setText(this.score, String(total));
    setText(
      this.scoreOutlook,
      pointsToNextStar === undefined
        ? STRINGS.score.allStars
        : STRINGS.score.toNextStar(pointsToNextStar)
    );
    this.scoreStars.forEach((star, index) => star.classList.toggle("is-earned", index < stars));
  }

  public setHint(hint: HintView | undefined, notes: readonly HintNote[]): void {
    const signature = JSON.stringify([hint?.place, hint?.keys, notes]);
    if (signature !== this.drawnHint) {
      this.drawnHint = signature;
      this.measuredPanels = undefined;
      this.hint.replaceChildren(
        ...(hint ? [element("div", "logi-hint-place", hint.place), ...hint.keys.map(hintKey)] : []),
        element("div", "logi-hint-notes", ...notes.flatMap(hintNote)),
        element("div", "logi-hint-progress")
      );
    }
    this.hint.style.setProperty("--progress", (hint?.progress ?? 0).toFixed(3));
  }

  public dispose(): void {
    this.root.remove();
  }

  private buildTally(): HTMLElement {
    const tiles = TALLY_TILES.map(({ tile, gauge, level }) => {
      const value = element("div", "logi-tile-value", "0");
      this.tallyValues.set(tile, value);
      return element(
        "div",
        `logi-tile logi-slab is-${tile}`,
        cylinderGauge(gauge, level),
        element("div", "logi-tile-count", value, element("div", "logi-tile-label", STRINGS.tiles[tile]))
      );
    });
    return element("div", "logi-tally", ...tiles);
  }
}

function hintNote({ key, text }: HintNote): HTMLElement[] {
  return [
    ...(key ? [element("kbd", "logi-key", key)] : []),
    element("span", "logi-hint-note", text),
  ];
}

function hintKey(line: HintKey): HTMLElement {
  return element(
    "div",
    `logi-hint-key${line.obstacle ? " is-blocked" : ""}`,
    element("kbd", "logi-key", line.key),
    element("span", "logi-hint-action", line.action),
    element("span", "logi-hint-obstacle", line.obstacle ?? "")
  );
}
