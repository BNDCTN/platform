import System from "./System";

export type ActionBindings = Record<string, ReadonlyArray<string>>;

export default class InputSystem extends System {
  private readonly pressedKeyCodes = new Set<string>();
  private readonly newlyPressedKeyCodes = new Set<string>();
  private readonly bindings = new Map<string, ReadonlyArray<string>>();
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
    this.bindings.clear();
  }

  /** Drag-look starts only on this element (the render view), not on other page canvases. */
  public setPointerSurface(element: HTMLElement): void {
    this.pointerSurface?.removeEventListener("mousedown", this.onMouseDown);
    this.pointerSurface = element;
    element.addEventListener("mousedown", this.onMouseDown);
  }

  public bind(action: string, keyCodes: ReadonlyArray<string>): void {
    this.bindings.set(action, keyCodes);
  }

  public bindAll(bindings: ActionBindings): void {
    for (const action of Object.keys(bindings)) {
      this.bind(action, bindings[action]);
    }
  }

  public isDown(action: string): boolean {
    const keyCodes = this.bindings.get(action);
    if (!keyCodes) {
      return false;
    }
    return keyCodes.some((keyCode) => this.pressedKeyCodes.has(keyCode));
  }

  /** True only on the frame the action went down - for one-shot commands. */
  public wasPressed(action: string): boolean {
    const keyCodes = this.bindings.get(action);
    if (!keyCodes) {
      return false;
    }
    return keyCodes.some((keyCode) => this.newlyPressedKeyCodes.has(keyCode));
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
