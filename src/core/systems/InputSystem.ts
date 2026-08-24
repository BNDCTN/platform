import System from "./System";

export type ActionBindings = Record<string, ReadonlyArray<string>>;

/**
 * Actions live in named contexts, and only the active ones answer. Two modes
 * can then claim the same physical keys without a flag somewhere deciding who
 * really meant it - an unbound action simply reads as released.
 */

export default class InputSystem extends System {
  private readonly pressedKeyCodes = new Set<string>();
  private readonly newlyPressedKeyCodes = new Set<string>();
  private readonly contexts = new Map<string, ActionBindings>();
  private activeContexts: ReadonlyArray<string> = [];
  private accumulatedMouseDeltaX = 0;
  private accumulatedMouseDeltaY = 0;
  private isDraggingView = false;
  private pointerSurface?: HTMLElement;

  public initialize(): void {
    window.addEventListener("keydown", this.onKeyDown);
    window.addEventListener("keyup", this.onKeyUp);
    window.addEventListener("mouseup", this.onMouseUp);
    window.addEventListener("mousemove", this.onMouseMove);
    window.addEventListener("blur", this.onBlur);
  }

  public dispose(): void {
    window.removeEventListener("keydown", this.onKeyDown);
    window.removeEventListener("keyup", this.onKeyUp);
    window.removeEventListener("mouseup", this.onMouseUp);
    window.removeEventListener("mousemove", this.onMouseMove);
    window.removeEventListener("blur", this.onBlur);
    this.pointerSurface?.removeEventListener("mousedown", this.onMouseDown);
    this.pointerSurface = undefined;
    this.pressedKeyCodes.clear();
    this.newlyPressedKeyCodes.clear();
    this.contexts.clear();
    this.activeContexts = [];
  }

  /** Drag-look starts only on this element (the render view), not on other page canvases. */
  public setPointerSurface(element: HTMLElement): void {
    this.pointerSurface?.removeEventListener("mousedown", this.onMouseDown);
    this.pointerSurface = element;
    element.addEventListener("mousedown", this.onMouseDown);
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
    return this.isAnyKeyIn(this.pressedKeyCodes, action);
  }

  /** True only on the frame the action went down - for one-shot commands. */
  public wasPressed(action: string): boolean {
    return this.isAnyKeyIn(this.newlyPressedKeyCodes, action);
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
    this.newlyPressedKeyCodes.clear();
    this.accumulatedMouseDeltaX = 0;
    this.accumulatedMouseDeltaY = 0;
  }

  private isAnyKeyIn(keyCodes: ReadonlySet<string>, action: string): boolean {
    for (const name of this.activeContexts) {
      const bound = this.contexts.get(name)?.[action];
      if (bound?.some((keyCode) => keyCodes.has(keyCode))) {
        return true;
      }
    }
    return false;
  }

  private onKeyDown = (event: KeyboardEvent): void => {
    // a repeat is the key being held, not pressed again, so it raises no edge
    if (!event.repeat) {
      this.newlyPressedKeyCodes.add(event.code);
    }
    // repeats still count as held: after a blur wiped the set, a key the user
    // never released only ever sends repeats, and dropping them would leave it
    // stuck released
    this.pressedKeyCodes.add(event.code);
  };

  private onKeyUp = (event: KeyboardEvent): void => {
    this.pressedKeyCodes.delete(event.code);
  };

  private onMouseDown = (event: MouseEvent): void => {
    if (event.button === 0) {
      this.isDraggingView = true;
    }
  };

  private onMouseUp = (event: MouseEvent): void => {
    if (event.button === 0) {
      this.isDraggingView = false;
    }
  };

  private onMouseMove = (event: MouseEvent): void => {
    if (!this.isDraggingView) {
      return;
    }
    this.accumulatedMouseDeltaX += event.movementX;
    this.accumulatedMouseDeltaY += event.movementY;
  };

  private onBlur = (): void => {
    this.pressedKeyCodes.clear();
    this.newlyPressedKeyCodes.clear();
    this.isDraggingView = false;
  };
}
