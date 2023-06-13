import * as THREE from "three";
import Program from "program";
import BaseController from "../base";

export default class LandscapeController extends BaseController {
  constructor(private readonly program: Program) {
    super();
  }

  public initialize() {
    this.addPlatform();
    return true;
  }

  private addPlatform() {
    const stoneTexture = new THREE.TextureLoader().load(
      "assets/textures/stone-texture-025.jpg"
    );

    stoneTexture.wrapS = THREE.RepeatWrapping;
    stoneTexture.wrapT = THREE.RepeatWrapping;
    stoneTexture.repeat.set(20, 10);

    const platformGeo = new THREE.BoxGeometry(250, 2, 100);
    const platformMaterial = new THREE.MeshPhysicalMaterial({
      color: 0xeeeeee,
      map: stoneTexture,
    });

    const platform = new THREE.Mesh(platformGeo, platformMaterial);

    platform.name = "Platform";
    platform.receiveShadow = true;

    this.program.controllers.sceneController.scene.add(platform);
  }
}
