import * as THREE from "three";
import LightingController from "../lighting/LightingController";
import LandscapeController from "../landscape/LandscapeController";
import CameraController from "../camera/CameraControl";
import { OBJLoader } from "three/examples/jsm/loaders/OBJLoader";
import { MTLLoader } from "three/examples/jsm/loaders/MTLLoader.js";

export default class SceneController {
  private lightingController: LightingController;
  private landscapeController: LandscapeController;

  public readonly scene = new THREE.Scene();
  public readonly cameraController: CameraController;

  constructor() {
    this.lightingController = new LightingController(this.scene);
    this.landscapeController = new LandscapeController(this.scene);
    this.cameraController = new CameraController(new THREE.Vector3(100, 50, 0));
    this.scene.add(new THREE.AmbientLight(0xffffff));

    this.renderF16();
  }

  public update(time: number) {
    this.cameraController.update();
  }

  private renderF16() {
    const mtlLoader = new MTLLoader();

    mtlLoader.load("models/f16m/f-16m.mtl", (materials) => {
      materials.preload();

      const objLoader = new OBJLoader();
      objLoader.setMaterials(materials);

      objLoader.load("models/f16m/f-16m.obj", (object) => {
        object.position.y = 2;
        object.traverse((child) => (child.castShadow = true));

        this.scene.add(object);
      });
    });
  }
}
