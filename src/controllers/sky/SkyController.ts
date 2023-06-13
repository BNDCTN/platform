import * as THREE from "three";
import BaseController from "../base";
import Program from "program";

export default class SkyController extends BaseController {
  private readonly textureUrl = "assets/textures/sky-texture.jpg";
  private readonly skyGeoRadius = 500;
  private readonly skyGeoWidthSegments = 32;
  private readonly skyGeoHeightSegments = 32;
  private readonly skyTextureWrapS = 10;
  private readonly skyTextureWrapT = 10;

  private skyGeo: any;
  private skyTexture: any;
  private skyMaterial: any;
  public skyMesh: any;

  constructor(private readonly program: Program) {
    super();
  }

  public initialize(): void {
    this.skyGeo = new THREE.SphereGeometry(
      this.skyGeoRadius,
      this.skyGeoWidthSegments,
      this.skyGeoHeightSegments
    );
    this.skyTexture = new THREE.TextureLoader().load(this.textureUrl);
    this.skyMaterial = new THREE.MeshPhongMaterial({ map: this.skyTexture });
    this.skyMesh = new THREE.Mesh(this.skyGeo, this.skyMaterial);
    this.skyTexture.wrapS = THREE.RepeatWrapping;
    this.skyTexture.wrapT = THREE.RepeatWrapping;
    this.skyTexture.repeat.set(this.skyTextureWrapS, this.skyTextureWrapT);
    this.skyMesh.material.side = THREE.BackSide;
    this.skyMesh.name = "SkyMesh";

    this.program.controllers.sceneController.scene.add(this.skyMesh);
  }
}
