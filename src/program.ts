import ViewManager from "./ViewManager";
import Controllers from "./controllers/Controllers";

class Program {
  private viewManager = new ViewManager(document);
  public readonly controllers: Controllers;

  constructor() {
    this.controllers = new Controllers(this);
    this.controllers.initialize();

    this.viewManager.onBodyLoad = this.onViewBodyLoad;
    this.viewManager.onBodyClick = this.onViewBodyClick;
    this.viewManager.onBodyResize = this.onViewBodyResize;
    this.viewManager.onCameraVelocityChange = this.onCameraVelocityChange;
    this.viewManager.onCameraFlyModeChange = this.onCameraFlyModeChange;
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

  private onCameraVelocityChange = (velocity: number): void => {
    this.controllers.renderController.cameraVelocityUpdate(velocity);
  };

  private onCameraFlyModeChange = (enable: boolean): void => {
    this.controllers.renderController.cameraFlyModeUpdate(enable);
  };

  private animate = (time: number): void => {
    this.viewManager.statsBegin();

    this.controllers.update(time);

    this.viewManager.statsEnd();
    requestAnimationFrame(this.animate);
  };
}

export default Program;
