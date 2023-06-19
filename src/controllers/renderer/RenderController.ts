import * as THREE from "three";
import Program from "program";
import BaseController from "../base";
import { GUI } from "dat.gui";

export default class RenderController extends BaseController {
  private renderer = new THREE.WebGLRenderer({ antialias: true });
  private gui = new GUI();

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

    const cameraGUI = this.gui.addFolder("Camera");
    cameraGUI.add(this.program.controllers.cameraController, "velocity", 0, 10);
    cameraGUI.add(this.program.controllers.cameraController, "flyMode");
    cameraGUI.open();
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
