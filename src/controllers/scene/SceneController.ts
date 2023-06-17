import * as THREE from "three";
import Program from "program";
import BaseController from "../base";
import { OBJLoader } from "three/examples/jsm/loaders/OBJLoader";
import { MTLLoader } from "three/examples/jsm/loaders/MTLLoader.js";

export default class SceneController extends BaseController {
  public readonly scene = new THREE.Scene();

  private readonly skyTextureUrl = "assets/textures/sky-texture.jpg";
  private readonly skyGeoRadius = 500;
  private readonly skyGeoWidthSegments = 32;
  private readonly skyGeoHeightSegments = 32;
  private readonly skyTextureWrapS = 10;
  private readonly skyTextureWrapT = 10;

  constructor(private readonly program: Program) {
    super();
  }

  public initialize(): void {
    this.renderSky();
    this.renderPlatform();
    this.renderFallingCube();

    const mtlLoader = new MTLLoader();

    mtlLoader.load("models/f16m/f-16m.mtl", (materials) => {
      materials.preload();

      const objLoader = new OBJLoader();
      objLoader.setMaterials(materials);

      objLoader.load("models/f16m/f-16m.obj", (object) => {
        object.position.y = 2;
        object.traverse((child) => (child.castShadow = true));

        this.scene.add(object);
        this.program.controllers.physicsController.createRigidBody(object, 1);
      });
    });
  }

  private renderSky() {
    const skyTexture = new THREE.TextureLoader().load(this.skyTextureUrl);
    const skyMesh = new THREE.Mesh(
      new THREE.SphereGeometry(
        this.skyGeoRadius,
        this.skyGeoWidthSegments,
        this.skyGeoHeightSegments
      ),
      new THREE.MeshPhongMaterial({ map: skyTexture })
    );

    skyTexture.wrapS = THREE.RepeatWrapping;
    skyTexture.wrapT = THREE.RepeatWrapping;
    skyTexture.repeat.set(this.skyTextureWrapS, this.skyTextureWrapT);
    skyMesh.material.side = THREE.BackSide;
    skyMesh.name = "SkyMesh";

    this.scene.add(skyMesh);
  }

  private renderPlatform() {
    const stoneTexture = new THREE.TextureLoader().load(
      "assets/textures/stone-texture-025.jpg"
    );

    stoneTexture.wrapS = THREE.RepeatWrapping;
    stoneTexture.wrapT = THREE.RepeatWrapping;
    stoneTexture.repeat.set(20, 15);

    const platform = new THREE.Mesh(
      new THREE.BoxGeometry(250, 2, 200),
      new THREE.MeshPhysicalMaterial({
        color: 0xeeeeee,
        map: stoneTexture,
      })
    );

    platform.name = "Platform";
    platform.receiveShadow = true;

    this.scene.add(platform);
    this.program.controllers.physicsController.createRigidBody(platform);
  }

  private renderFallingCube() {
    const cube = new THREE.Mesh(
      new THREE.BoxGeometry(25, 25, 25),
      new THREE.MeshPhongMaterial({
        color: Math.random() * 0xffffff,
      })
    );

    cube.position.set(0, 150, 18);
    cube.castShadow = true;

    this.scene.add(cube);
    this.program.controllers.physicsController.createRigidBody(cube, 1);
  }
}
