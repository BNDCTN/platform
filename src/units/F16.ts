import Ammo from "ammo.js";
import * as THREE from "three";
import { noop } from "ts-essentials";
import { FBXLoader } from "three/examples/jsm/loaders/FBXLoader";
import SphereControl from "../controllers/camera/controls/SphereControl";

export default class F16 {
  public model?: THREE.Object3D;

  private camera?: THREE.PerspectiveCamera;
  private readonly group = new THREE.Group();
  private readonly moveDirection = { left: 0, right: 0, forward: 0, back: 0 };

  private readonly sphereControl = new SphereControl(1, 0, 0);

  public async initialize(
    camera: THREE.PerspectiveCamera
  ): Promise<THREE.Object3D> {
    this.model = await this.load();

    // window.addEventListener("keydown", this.handleKeyDown, false);
    // window.addEventListener("keyup", this.handleKeyUp, false);

    this.camera = camera;
    this.group.add(this.model);
    this.group.add(this.camera);

    const { position } = this.group;

    this.camera.rotation.set(0, -Math.PI / 2, 0);
    this.camera.position.set(position.x - 200, position.y + 40, position.z);

    return this.group;
  }

  public update() {
    if (this.model) {
      const physicsBody = this.group.userData.physicsBody;
      const scalingFactor = 100;

      const moveX = this.moveDirection.forward - this.moveDirection.back;
      const moveZ = this.moveDirection.right - this.moveDirection.left;
      const moveY = 0;

      if (moveX == 0 && moveY == 0 && moveZ == 0) return;

      const resultantImpulse = new Ammo.btVector3(moveX, moveY, moveZ);
      resultantImpulse.op_mul(scalingFactor);

      physicsBody.setLinearVelocity(resultantImpulse);
    }
  }

  private handleKeyDown = (event: KeyboardEvent) => {
    const keyCode = event.code;

    switch (keyCode) {
      case "KeyW":
        this.moveDirection.forward = 1;
        break;

      case "KeyS":
        this.moveDirection.back = 1;
        break;

      case "KeyA":
        this.moveDirection.left = 1;
        break;

      case "KeyD":
        this.moveDirection.right = 1;
        break;
    }
  };

  private handleKeyUp = (event: KeyboardEvent) => {
    const keyCode = event.code;

    switch (keyCode) {
      case "KeyW":
        this.moveDirection.forward = 0;
        break;

      case "KeyS":
        this.moveDirection.back = 0;
        break;

      case "KeyA":
        this.moveDirection.left = 0;
        break;

      case "KeyD":
        this.moveDirection.right = 0;
        break;
    }
  };

  private splitBetweenYZAxes(value: number): {
    valueY: number;
    valueZ: number;
  } {
    const mid = Math.PI / 2;
    const theta = this.sphereControl.theta;
    const valueY =
      theta > mid
        ? (value * (theta - mid)) / mid
        : -value * ((mid - theta) / mid);
    const valueZ = theta > mid ? value - valueY : value * (theta / mid);
    return { valueY, valueZ };
  }

  private load(): Promise<THREE.Object3D> {
    const fbxLoader = new FBXLoader();

    return new Promise((resolve, reject) => {
      fbxLoader.load(
        "models/f16m/unwrapF16_details.fbx",
        (object) => {
          object.scale.set(0.1, 0.1, 0.1);
          object.position.set(0, 0, -5);

          object.traverse((child) => {
            if ((child as THREE.Mesh).isMesh) {
              child.castShadow = true;
              child.receiveShadow = true;
              // child.position.set(0, -150, 0);
            }
          });

          resolve(object);
        },
        noop,
        reject
      );
    });
  }
}
