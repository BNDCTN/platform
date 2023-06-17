import Program from "program";
import BaseController from "./base";
import SceneController from "./scene/SceneController";
import LightingController from "./lighting/LightingController";
import RenderController from "./renderer/RenderController";
import CameraController from "./camera/CameraController";
import PhysicsController from "./physics/PhysicsController";

export default class Controllers {
  readonly physicsController;
  readonly renderController;
  readonly sceneController;
  readonly lightingController;
  readonly cameraController;

  private readonly controllers: BaseController[];

  constructor(private readonly program: Program) {
    this.physicsController = new PhysicsController(program);
    this.renderController = new RenderController(program);
    this.sceneController = new SceneController(program);
    this.lightingController = new LightingController(program);
    this.cameraController = new CameraController(program);

    this.controllers = [
      this.physicsController,
      this.renderController,
      this.sceneController,
      this.lightingController,
      this.cameraController,
    ];
  }

  initialize() {
    this.controllers.forEach((controller) => controller.initialize());
  }

  dispose() {
    this.controllers.forEach((controller) => controller.dispose());
  }

  update(time: number) {
    this.controllers.forEach((controller) => controller.update(time));
  }
}
