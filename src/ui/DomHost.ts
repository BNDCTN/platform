import Stats from "stats.js";

export interface DomHostHandlers {
  onResize?: (width: number, height: number) => void;
}

/** Host chrome: canvas mount, stats meter, window resize. Game input lives in InputSystem. */
export default class DomHost {
  public readonly stats = new Stats();

  constructor(private readonly handlers: DomHostHandlers) {
    document.body.appendChild(this.stats.dom);
    window.addEventListener("resize", this.onResize);
  }

  public attach(view: HTMLElement): void {
    document.body.appendChild(view);
  }

  public get viewportWidth(): number {
    return document.body.offsetWidth;
  }

  public get viewportHeight(): number {
    return document.body.offsetHeight;
  }

  public dispose(): void {
    window.removeEventListener("resize", this.onResize);
    this.stats.dom.remove();
  }

  private onResize = (): void => {
    this.handlers.onResize?.(this.viewportWidth, this.viewportHeight);
  };
}
