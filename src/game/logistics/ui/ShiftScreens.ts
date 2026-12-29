import type InputSystem from "@/core/systems/InputSystem";
import { Actions, MenuActions } from "@/game/logistics/constants";
import type { OrderKind } from "@/game/logistics/model/OrderBook";
import type { ScoreLine, ShiftReport } from "@/game/logistics/model/scoring";
import { STRINGS } from "@/game/logistics/strings";
import { lowPolyBackdrop } from "./backdrop";
import { element } from "./dom";
import { icon } from "./icons";
import type { IconName } from "./icons";
import { picture, star } from "./pictures";
import type { PictureName } from "./pictures";

export interface ShiftCard {
  levelNumber: number;
  isUnlocked: boolean;
  bestScore?: number;
  stars: number;
}

/** Something on a screen that can be taken: it stands for an action, the same one its key raises. */
interface Option {
  action: string;
  element: HTMLElement;
}

const MOST_STARS = 3;
const MEAN_TIME_KINDS: readonly OrderKind[] = ["call", "deliver", "collect"];
/** What each shift adds to the one before, as a picture. */
const LEVEL_PICTURES: readonly PictureName[] = ["cylinder", "truck", "bell"];
const NOTHING_HOVERED = -1;
/** Kept free round a card that had to be shrunk, which also holds a slab's side face under it. */
const WINDOW_MARGIN_PIXELS = 10;
const FULL_SIZE = 1;

/**
 * The screens that cover the floor: choosing a shift, the pause and the
 * report. Every option can be taken three ways - its own key, the arrows and
 * Enter, or a click - and all three are read from the input system: this class
 * listens to nothing, it only asks the page which option the cursor is on, and
 * how big the window is. A window too small for a card shows the whole card
 * smaller: a menu never scrolls.
 */
export default class ShiftScreens {
  private readonly card = element("div", "logi-screen-card");
  private readonly root = element("div", "logi-screen", lowPolyBackdrop(), this.card);

  private options: Option[] = [];
  private selectedIndex = 0;
  private hoveredIndex = NOTHING_HOVERED;
  private cardScale = FULL_SIZE;

  constructor() {
    this.hide();
    document.body.append(this.root);
  }

  /** Clicks land here, not on the view underneath: the input system has to be told so. */
  public get panel(): HTMLElement {
    return this.root;
  }

  public hide(): void {
    this.root.hidden = true;
    this.options = [];
  }

  /** The action of the option taken this frame, if one was. */
  public poll(input: InputSystem): string | undefined {
    this.fitCardToWindow();
    if (this.options.length === 0) {
      return undefined;
    }
    this.followCursor();
    const step =
      (input.wasPressed(MenuActions.next) ? 1 : 0) - (input.wasPressed(MenuActions.previous) ? 1 : 0);
    if (step !== 0) {
      this.select((this.selectedIndex + step + this.options.length) % this.options.length);
    }
    if (input.wasPressed(MenuActions.click) && this.hoveredIndex !== NOTHING_HOVERED) {
      return this.options[this.hoveredIndex].action;
    }
    return input.wasPressed(MenuActions.confirm)
      ? this.options[this.selectedIndex].action
      : undefined;
  }

  public showChooser(cards: readonly ShiftCard[]): void {
    const shifts = cards.map(shiftCard);
    const playable = shifts.flatMap(({ option }) => option ?? []);
    this.show(
      "is-title",
      playable,
      // the newest shift open is the one most likely wanted
      playable.length - 1,
      element(
        "div",
        "logi-title",
        element("div", "logi-title-mark", picture("threeStates")),
        element(
          "div",
          "logi-title-words",
          element("h1", "logi-screen-title", STRINGS.title),
          element("p", "logi-screen-subtitle", STRINGS.subtitle)
        )
      ),
      element("h2", "logi-screen-heading", STRINGS.menu.chooseShift),
      element("div", "logi-shift-cards", ...shifts.map(({ card }) => card)),
      howToChoose(),
      element(
        "div",
        "logi-controls-panel logi-slab",
        element("h2", "logi-screen-heading", STRINGS.menu.controlsHeading),
        element(
          "div",
          "logi-controls",
          ...STRINGS.menu.controls.flatMap(([keys, action]) => [
            element("kbd", "logi-key", keys),
            element("span", "logi-controls-action", action),
          ])
        )
      )
    );
  }

  public showLoading(): void {
    this.show(
      "is-title",
      [],
      0,
      element(
        "div",
        "logi-loading",
        element("div", "logi-title-mark is-busy", picture("threeStates")),
        element("p", "logi-screen-subtitle", STRINGS.menu.loading)
      )
    );
  }

  public showPause(): void {
    const options = [
      option(Actions.resume, "Esc", STRINGS.menu.resume, "play"),
      option(Actions.restart, "R", STRINGS.menu.restart, "again"),
      option(Actions.leave, "L", STRINGS.menu.leave, "back"),
    ];
    this.show(
      "is-pause",
      options,
      0,
      element("h1", "logi-screen-title", STRINGS.menu.paused),
      element("div", "logi-options is-stacked", ...options.map((each) => each.element)),
      howToChoose()
    );
  }

  public showReport(levelNumber: number, report: ShiftReport, canPlayNext: boolean): void {
    const outlook =
      report.pointsToNextStar === undefined
        ? STRINGS.report.allStars
        : STRINGS.report.toNextStar(report.pointsToNextStar);
    const options = [
      ...(canPlayNext ? [option(Actions.nextShift, "N", STRINGS.menu.nextShift, "forward")] : []),
      option(Actions.restart, "R", STRINGS.menu.again, "again"),
      option(Actions.leave, "L", STRINGS.menu.leave, "back"),
    ];

    this.show(
      "is-report",
      options,
      0,
      element("h1", "logi-screen-title", STRINGS.report.heading(levelNumber)),
      starRow(report.stars, "logi-report-stars"),
      element(
        "div",
        "logi-report-lines",
        ...report.lines.flatMap(reportLine),
        element("span", "logi-report-total", STRINGS.report.total),
        element("span", "logi-report-total"),
        element("span", "logi-report-total is-points", String(report.total))
      ),
      element("p", "logi-screen-subtitle", outlook),
      report.stars === 0 ? element("p", "logi-screen-subtitle", STRINGS.report.noStar) : "",
      element(
        "div",
        "logi-report-means",
        element("span", "logi-report-means-heading", STRINGS.report.meanHeading),
        ...MEAN_TIME_KINDS.map((kind) => meanTime(kind, report))
      ),
      element("div", "logi-options", ...options.map((each) => each.element)),
      howToChoose()
    );
  }

  public dispose(): void {
    this.root.remove();
  }

  private show(
    kind: string,
    options: Option[],
    selectedIndex: number,
    ...content: Array<string | Node>
  ): void {
    this.card.replaceChildren(...content);
    this.card.className = `logi-screen-card${kind === "is-title" ? "" : " logi-slab"}`;
    this.root.className = `logi-screen ${kind}`;
    this.root.hidden = false;
    this.options = options;
    this.hoveredIndex = NOTHING_HOVERED;
    this.select(Math.max(0, selectedIndex));
    this.fitCardToWindow();
  }

  /** Asked every frame a screen is up, in place of a resize listener. */
  private fitCardToWindow(): void {
    if (this.root.hidden) {
      return;
    }
    const room = (windowPixels: number, cardPixels: number): number =>
      (windowPixels - 2 * WINDOW_MARGIN_PIXELS) / cardPixels;
    const scale = Math.min(
      FULL_SIZE,
      room(window.innerWidth, this.card.offsetWidth),
      room(window.innerHeight, this.card.offsetHeight)
    );
    if (scale !== this.cardScale) {
      this.cardScale = scale;
      this.card.style.transform = scale === FULL_SIZE ? "" : `scale(${scale})`;
    }
  }

  /**
   * The highlight goes to an option when the cursor comes onto it, and not
   * while it merely rests there: otherwise a mouse left lying on one option
   * would take the highlight back from the arrow keys on every frame.
   */
  private followCursor(): void {
    const hovered = this.options.findIndex((each) => each.element.matches(":hover"));
    if (hovered !== this.hoveredIndex && hovered !== NOTHING_HOVERED) {
      this.select(hovered);
    }
    this.hoveredIndex = hovered;
  }

  private select(index: number): void {
    this.selectedIndex = index;
    this.options.forEach((each, at) => each.element.classList.toggle("is-selected", at === index));
  }
}

function option(action: string, key: string, label: string, drawn: IconName): Option {
  return {
    action,
    element: element(
      "div",
      "logi-option logi-slab",
      icon(drawn),
      element("span", "logi-option-label", label),
      element("kbd", "logi-key", key)
    ),
  };
}

function shiftCard(card: ShiftCard): { card: HTMLElement; option?: Option } {
  const { name, teaches } = STRINGS.levels[card.levelNumber - 1];
  const standing = !card.isUnlocked
    ? STRINGS.menu.locked(card.levelNumber - 1)
    : card.bestScore === undefined
      ? STRINGS.menu.notPlayed
      : STRINGS.menu.best(card.bestScore);

  const drawn = element(
    "div",
    `logi-shift-card logi-slab${card.isUnlocked ? " logi-option" : " is-locked"}`,
    element(
      "div",
      "logi-shift-picture",
      picture(card.isUnlocked ? LEVEL_PICTURES[card.levelNumber - 1] : "padlock"),
      element("kbd", "logi-key", String(card.levelNumber))
    ),
    element("div", "logi-shift-number", STRINGS.menu.shift(card.levelNumber)),
    element("div", "logi-shift-name", name),
    element("div", "logi-shift-teaches", teaches),
    starRow(card.stars, "logi-shift-stars"),
    element("div", "logi-shift-standing", standing),
    element("div", "logi-shift-start logi-slab", icon("play"), STRINGS.menu.start)
  );
  return {
    card: drawn,
    option: card.isUnlocked
      ? { action: Actions.chooseShift[card.levelNumber - 1], element: drawn }
      : undefined,
  };
}

function starRow(earned: number, className: string): HTMLElement {
  return element(
    "div",
    className,
    ...Array.from({ length: MOST_STARS }, (_unused, index) => star(index < earned))
  );
}

function howToChoose(): HTMLElement {
  return element(
    "div",
    "logi-how-to-choose",
    ...STRINGS.menu.howToChoose.flatMap(([keys, what]) => [
      element("kbd", "logi-key", keys),
      element("span", "", what),
    ])
  );
}

function reportLine(line: ScoreLine): HTMLElement[] {
  const sign = line.points > 0 ? "+" : "";
  return [
    element("span", "logi-report-term", STRINGS.report.terms[line.term]),
    element("span", "logi-report-count", String(line.count)),
    element("span", `logi-report-points${line.points < 0 ? " is-loss" : ""}`, `${sign}${line.points}`),
  ];
}

function meanTime(kind: OrderKind, report: ShiftReport): HTMLElement {
  const seconds = report.meanSecondsToClose[kind];
  const shown =
    seconds === undefined ? STRINGS.report.meanNone : STRINGS.report.meanSeconds(Math.round(seconds));
  return element(
    "span",
    "logi-report-mean",
    element("b", "", STRINGS.orders.kinds[kind]),
    shown
  );
}
