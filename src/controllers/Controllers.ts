import Program from "program";
import BaseController from "./base";
import SceneController from "./scene/SceneController";
import LightingController from "./lighting/LightingController";
import LandscapeController from "./landscape/LandscapeController";
import RenderController from "./renderer/RenderController";
import CameraController from "./camera/CameraController";
import SkyController from "./sky/SkyController";

export default class Controllers {
  readonly renderController;
  readonly sceneController;
  readonly lightingController;
  readonly landscapeController;
  readonly cameraController;
  readonly skyController;

  readonly controllers: BaseController[];

  constructor(private readonly program: Program) {
    this.renderController = new RenderController(program);
    this.sceneController = new SceneController(program);
    this.lightingController = new LightingController(program);
    this.landscapeController = new LandscapeController(program);
    this.cameraController = new CameraController(program);
    this.skyController = new SkyController(program);

    this.controllers = [
      this.renderController,
      this.sceneController,
      this.lightingController,
      this.landscapeController,
      this.cameraController,
      this.skyController,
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
