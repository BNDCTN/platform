declare type EventHandler = Function | undefined;

class ViewManager {
  private head: HTMLHeadElement | undefined;
  private body: HTMLElement | undefined;

  private sight: HTMLElement | undefined;
  private stats: any;

  public onBodyLoad: EventHandler;
  public onBodyClick: EventHandler;
  public onBodyResize: EventHandler;

  constructor(private document: HTMLDocument) {
    this.head = document.head;
    this.body = document.body;
    this._init();
  }

  public attach(view: HTMLElement) {
    if (this.body) {
      this.body.appendChild(view);
    }
  }

  public statsBegin() {
    if (this.stats) {
      this.stats.begin();
    }
  }

  public statsEnd() {
    if (this.stats) {
      this.stats.end();
    }
  }

  private async _init() {
    await this.includeScript(
      "text/javascript",
      "//mrdoob.github.io/stats.js/build/stats.min.js"
    );
    this.attachSight();
    this.attachStats();
    if (this.body) {
      this.body.onload = this._onBodyLoad;
      this.body.onclick = this._onBodyClick;
      this.body.onresize = this._onBodyResize;
    }
  }

  private includeScript(type: string, src: string) {
    return new Promise((resolve, reject) => {
      if (!this.head) {
        return reject(new Error("no <head> presented"));
      }
      const script = this.document.createElement("script");
      script.type = type;
      script.src = src;
      script.onload = resolve;
      this.head.appendChild(script);
    });
  }

  private attachSight() {
    if (this.body) {
      this.sight = document.createElement("div");
      this.sight.className = "sight";
      this.sight.innerHTML = "<span></span>";
      this.body.appendChild(this.sight);
    }
  }

  private async attachStats() {
    this.stats = new Stats();
    this.document.body.appendChild(this.stats.dom);
    this.stats.update();
  }

  private _onBodyLoad = (event: Event): void => {
    if (this.onBodyLoad) {
      this.onBodyLoad();
    }
  };

  private _onBodyClick = (event: Event): void => {
    if (this.onBodyClick) {
      this.onBodyClick();
    }
  };

  private _onBodyResize = (event: Event): void => {
    if (this.onBodyResize) {
      this.onBodyResize();
    }
  };
}

export default ViewManager;
