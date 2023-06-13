import * as THREE from "three";
import Program from "program";
import BaseController from "../base";

export default class RenderController extends BaseController {
  private renderer = new THREE.WebGLRenderer();

  public get domElement(): HTMLElement {
    return this.renderer.domElement;
  }

  constructor(private readonly program: Program) {
    super();
  }

  public initialize() {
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
    this.program.controllers.cameraController.cameraControl.velocity = velocity;
  }

  public cameraFlyModeUpdate(enable: boolean) {
    this.program.controllers.cameraController.cameraControl.flyMode = enable;
  }

  public update(time: number) {
    const { scene } = this.program.controllers.sceneController;
    const { camera } = this.program.controllers.cameraController.cameraControl;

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
