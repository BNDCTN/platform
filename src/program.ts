import * as THREE from "three";
import ViewManager from "./ViewManager";
import RenderController from "./controllers/renderer/RenderController";

class Program {
  private viewManager = new ViewManager(document);
  private renderController = new RenderController(new THREE.WebGLRenderer());
  private composer: any;

  constructor() {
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
    this.viewManager.attach(this.renderController.domElement);
  };

  private onViewBodyClick = (): void => {
    this.renderController.requestPointerLock();
  };

  private onViewBodyResize = (): void => {
    this.renderController.resize();
  };

  private onCameraVelocityChange = (velocity: number): void => {
    this.renderController.cameraVelocityUpdate(velocity);
  };

  private onCameraFlyModeChange = (enable: boolean): void => {
    this.renderController.cameraFlyModeUpdate(enable);
  };

  private animate = (time: number): void => {
    this.viewManager.statsBegin();

    this.renderController.update(time);

    this.viewManager.statsEnd();
    requestAnimationFrame(this.animate);
  };
}

export default Program;
