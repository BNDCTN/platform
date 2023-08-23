import ViewManager from "./ViewManager";
import Controllers from "./controllers/Controllers";
import EventEmitter from "./events/EventEmitter";
import { Events } from "./events/Program";

class Program extends EventEmitter {
  private viewManager = new ViewManager(document);
  public readonly controllers: Controllers;

  constructor() {
    super();
    this.controllers = new Controllers(this);
    this.controllers.initialize();

    this.viewManager.onBodyLoad = this.onViewBodyLoad;
    this.viewManager.onBodyClick = this.onViewBodyClick;
    this.viewManager.onBodyResize = this.onViewBodyResize;
  }

  public main(): void {
    requestAnimationFrame(this.animate);
  }

  private onViewBodyLoad = (): void => {
    this.viewManager.attach(this.controllers.renderController.domElement);
  };

  private onViewBodyClick = (): void => {
    this.controllers.renderController.requestPointerLock();
  };

  private onViewBodyResize = (): void => {
    this.controllers.renderController.resize();
  };

  private animate = (time: number): void => {
    this.viewManager.statsBegin();

    this.controllers.update(time);
    this.emit(Events.Update, time);

    this.viewManager.statsEnd();
    requestAnimationFrame(this.animate);
  };
}

export default Program;
