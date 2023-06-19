import * as THREE from "three";
import Program from "program";
import BaseController from "../base";

export default class LightingController extends BaseController {
  private readonly mainLightPosX = 0;
  private readonly mainLightPosY = 75;
  private readonly mainLightPosZ = 300;

  private mainLightGeo: any;
  private mainLightMaterial: any;
  private mainLightMesh: any;

  public mainLight: any;

  constructor(private program: Program) {
    super();
  }

  public initialize() {
    this.setMainLight();
  }

  private setMainLight() {
    this.mainLightGeo = new THREE.SphereGeometry(5, 32, 32);
    this.mainLightMaterial = new THREE.MeshBasicMaterial({ color: 0xffffff });
    this.mainLightMesh = new THREE.Mesh(
      this.mainLightGeo,
      this.mainLightMaterial
    );
    this.mainLight = new THREE.PointLight(0xffffff, 2, 1000);
    this.mainLight.castShadow = true;

    this.mainLightMesh.position.set(
      this.mainLightPosX,
      this.mainLightPosY,
      this.mainLightPosZ
    );
    this.mainLight.position.set(
      this.mainLightPosX,
      this.mainLightPosY,
      this.mainLightPosZ
    );

    this.mainLight.shadow.mapSize.width = 4096;
    this.mainLight.shadow.mapSize.height = 4096;

    this.mainLightMesh.name = "MainLightMesh";

    this.program.controllers.sceneController.scene.add(
      new THREE.AmbientLight(0xffffff, 0.5)
    );
    this.program.controllers.sceneController.scene.add(this.mainLight);
    this.program.controllers.sceneController.scene.add(this.mainLightMesh);
  }
}
