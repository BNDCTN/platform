import * as THREE from "three";
import Program from "program";
import BaseController from "../base";
import { OBJLoader } from "three/examples/jsm/loaders/OBJLoader";
import { MTLLoader } from "three/examples/jsm/loaders/MTLLoader.js";

export default class SceneController extends BaseController {
  public readonly scene = new THREE.Scene();

  constructor(private readonly program: Program) {
    super();
  }

  public initialize(): void {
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
