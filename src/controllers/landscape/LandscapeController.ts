import * as THREE from "three";
import SkyController from "./SkyController";
import LightingController from "../lighting/LightingController";

export default class LandscapeController {
  private skyController: SkyController;
  private lightingController: LightingController;

  public platform: any;

  constructor(private scene: any) {
    this.skyController = new SkyController(scene);
    this.lightingController = new LightingController(scene);
    this.initialize();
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
    this.scene.add(platform);

    // this.lightingController.lightUpCorners(platform);

    this.platform = platform;
  }

  private initialize() {
    this.addPlatform();
  }
}
