import System from "./System";

export type ActionBindings = Record<string, ReadonlyArray<string>>;

/**
 * Mouse buttons bind like keys, under these codes. They answer only for presses
 * on the pointer surface or on a panel that was added beside it.
 */
export const MouseButtons = {
  left: "Mouse0",
  middle: "Mouse1",
  right: "Mouse2",
} as const;

const MOUSE_CODES: ReadonlyArray<string> = Object.values(MouseButtons);
const LEFT_BUTTON = 0;

/**
 * Actions live in named contexts, and only the active ones answer. Two modes
 * can then claim the same physical keys without a flag somewhere deciding who
 * really meant it - an unbound action simply reads as released.
 */

export default class InputSystem extends System {
  private readonly pressedCodes = new Set<string>();
  private readonly newlyPressedCodes = new Set<string>();
  private readonly contexts = new Map<string, ActionBindings>();
  private activeContexts: ReadonlyArray<string> = [];
  private accumulatedMouseDeltaX = 0;
  private accumulatedMouseDeltaY = 0;
  private isDraggingView = false;
  private capturesPointer = false;
  private pointerSurface?: HTMLElement;
  private readonly clickablePanels = new Set<HTMLElement>();

  public initialize(): void {
    window.addEventListener("keydown", this.onKeyDown);
    window.addEventListener("keyup", this.onKeyUp);
    window.addEventListener("mouseup", this.onMouseUp);
    window.addEventListener("mousemove", this.onMouseMove);
    window.addEventListener("blur", this.onBlur);
    document.addEventListener("pointerlockchange", this.onPointerLockChange);
  }

  public dispose(): void {
    window.removeEventListener("keydown", this.onKeyDown);
    window.removeEventListener("keyup", this.onKeyUp);
    window.removeEventListener("mouseup", this.onMouseUp);
    window.removeEventListener("mousemove", this.onMouseMove);
    window.removeEventListener("blur", this.onBlur);
    document.removeEventListener("pointerlockchange", this.onPointerLockChange);
    this.capturePointer(false);
    this.pointerSurface?.removeEventListener("mousedown", this.onMouseDown);
    this.pointerSurface = undefined;
    [...this.clickablePanels].forEach((panel) => this.removeClickablePanel(panel));
    this.pressedCodes.clear();
    this.newlyPressedCodes.clear();
    this.contexts.clear();
    this.activeContexts = [];
  }

  /** Looking and mouse buttons start only on this element (the render view), not on other page canvases. */
  public setPointerSurface(element: HTMLElement): void {
    this.pointerSurface?.removeEventListener("mousedown", this.onMouseDown);
    this.pointerSurface = element;
    element.addEventListener("mousedown", this.onMouseDown);
  }

  /**
   * A menu drawn over the view covers the pointer surface, so its own presses
   * are counted too. They only raise the button's action: they never start a
   * look and never take the cursor. Which option the cursor is on is the
   * menu's to say, with `element.matches(":hover")`.
   */
  public addClickablePanel(panel: HTMLElement): void {
    this.clickablePanels.add(panel);
    panel.addEventListener("mousedown", this.onPanelMouseDown);
  }

  public removeClickablePanel(panel: HTMLElement): void {
    this.clickablePanels.delete(panel);
    panel.removeEventListener("mousedown", this.onPanelMouseDown);
  }

  /**
   * Off, the mouse looks only while the left button is held - right for a view
   * you glance around now and then. On, a click on the pointer surface takes the
   * cursor and the mouse looks freely until Escape gives it back - right for a
   * first-person game, where the buttons are needed for something else.
   */
  public capturePointer(enabled: boolean): void {
    this.capturesPointer = enabled;
    if (!enabled && this.isPointerCaptured) {
      document.exitPointerLock();
    }
  }

  public get isPointerCaptured(): boolean {
    return this.pointerSurface !== undefined && document.pointerLockElement === this.pointerSurface;
  }

  public defineContext(name: string, bindings: ActionBindings): void {
    // copied so adding or dropping an action on the caller's object cannot rebind
    // a live context; the key arrays are ReadonlyArray, so they need no copy
    this.contexts.set(name, { ...bindings });
  }

  /** Replaces the active set; an action bound in any of them answers. */
  public useContexts(...names: ReadonlyArray<string>): void {
    this.activeContexts = names;
  }

  public hasContext(name: string): boolean {
    return this.activeContexts.includes(name);
  }

  public isDown(action: string): boolean {
    return this.isAnyCodeIn(this.pressedCodes, action);
  }

  /** True only on the frame the action went down - for one-shot commands. */
  public wasPressed(action: string): boolean {
    return this.isAnyCodeIn(this.newlyPressedCodes, action);
  }

  public axis(positiveAction: string, negativeAction: string): number {
    return (this.isDown(positiveAction) ? 1 : 0) - (this.isDown(negativeAction) ? 1 : 0);
  }

  public get mouseDeltaX(): number {
    return this.accumulatedMouseDeltaX;
  }

  public get mouseDeltaY(): number {
    return this.accumulatedMouseDeltaY;
  }

  /** Engine calls this once a frame, after everything has read the input. */
  public endFrame(): void {
    this.newlyPressedCodes.clear();
    this.accumulatedMouseDeltaX = 0;
    this.accumulatedMouseDeltaY = 0;
  }

  private isAnyCodeIn(codes: ReadonlySet<string>, action: string): boolean {
    for (const name of this.activeContexts) {
      const bound = this.contexts.get(name)?.[action];
      if (bound?.some((code) => codes.has(code))) {
        return true;
      }
    }
    return false;
  }

  private onKeyDown = (event: KeyboardEvent): void => {
    // a repeat is the key being held, not pressed again, so it raises no edge
    if (!event.repeat) {
      this.newlyPressedCodes.add(event.code);
    }
    // repeats still count as held: after a blur wiped the set, a key the user
    // never released only ever sends repeats, and dropping them would leave it
    // stuck released
    this.pressedCodes.add(event.code);
  };

  private onKeyUp = (event: KeyboardEvent): void => {
    this.pressedCodes.delete(event.code);
  };

  private onMouseDown = (event: MouseEvent): void => {
    if (this.capturesPointer && !this.isPointerCaptured) {
      // the click that takes the cursor is not also a press, or it would fire a shot
      this.requestPointerCapture();
      return;
    }
    this.newlyPressedCodes.add(mouseCode(event.button));
    this.pressedCodes.add(mouseCode(event.button));
    if (event.button === LEFT_BUTTON) {
      this.isDraggingView = true;
    }
  };

  private onPanelMouseDown = (event: MouseEvent): void => {
    this.newlyPressedCodes.add(mouseCode(event.button));
    this.pressedCodes.add(mouseCode(event.button));
  };

  private onMouseUp = (event: MouseEvent): void => {
    this.pressedCodes.delete(mouseCode(event.button));
    if (event.button === LEFT_BUTTON) {
      this.isDraggingView = false;
    }
  };

  private onMouseMove = (event: MouseEvent): void => {
    const isLooking = this.capturesPointer ? this.isPointerCaptured : this.isDraggingView;
    if (!isLooking) {
      return;
    }
    this.accumulatedMouseDeltaX += event.movementX;
    this.accumulatedMouseDeltaY += event.movementY;
  };

  /** Escape, or the browser, took the cursor back: whatever was held on the mouse no longer is. */
  private onPointerLockChange = (): void => {
    if (!this.isPointerCaptured) {
      MOUSE_CODES.forEach((code) => this.pressedCodes.delete(code));
    }
  };

  private requestPointerCapture(): void {
    // older browsers return nothing; newer ones a promise that rejects when the
    // lock is refused, as Chrome does for a moment after Escape. The next click retries.
    const request = this.pointerSurface?.requestPointerLock() as Promise<void> | undefined;
    request?.catch(() => {});
  }

  private onBlur = (): void => {
    this.pressedCodes.clear();
    this.newlyPressedCodes.clear();
    this.isDraggingView = false;
  };
}

function mouseCode(button: number): string {
  return `Mouse${button}`;
}
