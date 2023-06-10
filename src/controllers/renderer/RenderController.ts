import * as THREE from "three";
import SceneController from "../scene/SceneController";

export default class RenderController {
  public readonly sceneController = new SceneController();

  public get domElement(): HTMLElement {
    return this.renderer.domElement;
  }

  constructor(private renderer: any) {
    this.renderer.setSize(
      document.body.offsetWidth,
      document.body.offsetHeight
    );
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  }

  public resize() {
    this.setRendererSize();
  }

  public requestPointerLock() {
    this.renderer.domElement.requestPointerLock();
  }

  public cameraVelocityUpdate(velocity: number) {
    this.sceneController.cameraControl.velocity = velocity * velocity * 0.02;
  }

  public cameraFlyModeUpdate(enable: boolean) {
    this.sceneController.cameraControl.flyMode = enable;
  }

  public update(time: number) {
    const {
      scene,
      cameraControl: { camera },
    } = this.sceneController;

    this.sceneController.update(time);
    this.renderer.render(scene, camera);
  }

  private setRendererSize() {
    this.renderer.setSize(
      document.body.offsetWidth,
      document.body.offsetHeight
    );
    this.renderer.domElement.style.marginLeft =
      -(this.renderer.domElement.offsetWidth - document.body.offsetWidth) / 2 +
      "px";
  }
}
