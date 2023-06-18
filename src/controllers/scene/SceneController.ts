import * as THREE from "three";
import Program from "program";
import BaseController from "../base";
import { OBJLoader } from "three/examples/jsm/loaders/OBJLoader";
import { MTLLoader } from "three/examples/jsm/loaders/MTLLoader.js";
import { RGBELoader } from "three/examples/jsm/loaders/RGBELoader";

export default class SceneController extends BaseController {
  public readonly scene = new THREE.Scene();
  private airplane?: THREE.Object3D;

  constructor(private readonly program: Program) {
    super();
  }

  public initialize(): void {
    this.renderSky();
    this.renderPlatform();
    this.renderFallingCube();

    const mtlLoader = new MTLLoader();

    mtlLoader.load("models/f16m/f-16.mtl", (materials) => {
      materials.preload();

      const objLoader = new OBJLoader();
      objLoader.setMaterials(materials);

      objLoader.load("models/f16m/f-16.obj", (object) => {
        object.position.set(0, 200, 0);

        object.traverse((child) => {
          child.castShadow = true;
        });

        this.airplane = object;

        this.scene.add(object);
        this.program.controllers.physicsController.createRigidBody(object, 1);

        /**
         * testing
         */
        const boundingBox = new THREE.Box3().setFromObject(object);
        const dimensions = boundingBox.getSize(new THREE.Vector3());
        const geometry = new THREE.BoxGeometry(
          dimensions.x,
          dimensions.y,
          dimensions.z
        );
        const edges = new THREE.EdgesGeometry(geometry);
        const line = new THREE.LineSegments(
          edges,
          new THREE.LineBasicMaterial({ color: 0xffffff })
        );

        line.position.set(
          object.position.x,
          object.position.y,
          object.position.z
        );
        
        this.airplane.userData.edges = line;
        this.scene.add(line);
        /**
         * testing
         */
      });
    });
  }

  public update(time?: number | undefined): void {
    if (this.airplane) {
      const position = this.airplane.position;
      const rotation = this.airplane.rotation;
      this.airplane.userData.edges.position.set(
        position.x,
        position.y,
        position.z
      );
      this.airplane.userData.edges.rotation.set(
        rotation.x,
        rotation.y,
        rotation.z
      );
    }
  }

  private renderSky() {
    new RGBELoader().load(
      "assets/textures/26_southport_beach.hdr",
      (texture) => {
        texture.mapping = THREE.EquirectangularReflectionMapping;
        this.scene.background = texture;
      }
    );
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

    cube.position.set(0, 50, 50);
    cube.castShadow = true;

    this.scene.add(cube);
    this.program.controllers.physicsController.createRigidBody(cube, 1);
  }
}
