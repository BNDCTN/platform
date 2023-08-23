import * as THREE from "three";
import Program from "program";
import BaseController from "../base";
import { FBXLoader } from "three/examples/jsm/loaders/FBXLoader";
import { RGBELoader } from "three/examples/jsm/loaders/RGBELoader";
import { Water } from "three/examples/jsm/objects/Water";
import F16 from "../../units/F16";

export default class SceneController extends BaseController {
  public readonly scene = new THREE.Scene();

  private clock = new THREE.Clock();
  private hitboxes: Array<THREE.LineSegments> = [];
  private animationMixer?: THREE.AnimationMixer;
  private water?: Water;
  private f16: F16;

  constructor(private readonly program: Program) {
    super();
    this.f16 = new F16();
  }

  public initialize(): void {
    this.renderSky();
    this.renderWater();
    this.renderPlatform();
    this.renderFallingItems();
    this.renderAnimatedFan();

    this.f16
      .initialize(
        this.program.controllers.cameraController.cameraControl.camera
      )
      .then((group) => {
        this.scene.add(group);
        // this.drawHitbox(group);

        group.traverse((child) => {
          if ((child as THREE.Mesh).isMesh) {
            this.program.controllers.physicsController.createRigidBodyFromMesh(
              child as THREE.Mesh,
              1
            );
          }
        });
      });
  }

  public update(time?: number | undefined): void {
    this.animationMixer?.update(this.clock.getDelta());

    this.hitboxes.forEach((hitbox) => {
      hitbox.position.set(
        hitbox.userData.object.position.x,
        hitbox.userData.object.position.y,
        hitbox.userData.object.position.z
      );
      hitbox.rotation.set(
        hitbox.userData.object.rotation.x,
        hitbox.userData.object.rotation.y,
        hitbox.userData.object.rotation.z
      );
    });

    if (this.water) {
      (this.water.material as any).uniforms["time"].value += 1.0 / 60.0;
    }

    this.f16.update();
  }

  private drawHitbox(object: THREE.Object3D) {
    const boundingBox = new THREE.Box3().setFromObject(object);
    const dimensions = boundingBox.getSize(new THREE.Vector3());
    const geometry = new THREE.BoxGeometry(
      dimensions.x,
      dimensions.y,
      dimensions.z
    );
    const edges = new THREE.EdgesGeometry(geometry);
    const hitbox = new THREE.LineSegments(
      edges,
      new THREE.LineBasicMaterial({ color: 0xffffff })
    );

    hitbox.position.set(
      object.position.x,
      object.position.y,
      object.position.z
    );

    hitbox.rotation.set(
      object.rotation.x,
      object.rotation.y,
      object.rotation.z
    );

    hitbox.quaternion.set(
      object.quaternion.x,
      object.quaternion.y,
      object.quaternion.z,
      object.quaternion.w
    );

    hitbox.userData.object = object;
    this.hitboxes.push(hitbox);
    this.scene.add(hitbox);
  }

  private renderAnimatedFan() {
    const fbxLoader = new FBXLoader();

    fbxLoader.load("models/animation.fbx", (object) => {
      object.scale.set(0.1, 0.1, 0.1);
      object.position.set(140, 50, 0);

      object.traverse((child) => {
        if ((child as THREE.Mesh).isMesh) {
          child.castShadow = true;
          child.receiveShadow = true;
        }
      });

      this.scene.add(object);
      this.program.controllers.physicsController.createRigidBodyBox(object, 10);

      this.drawHitbox(object);

      this.animationMixer = new THREE.AnimationMixer(object);
      const animationAction = this.animationMixer.clipAction(
        (object as any).animations[0]
      );
      animationAction.play();
    });

    fbxLoader.load("models/mountains.fbx", (object) => {
      object.scale.set(0.01, 0.01, 0.01);
      object.position.set(4000, -500, -4000);
      object.rotation.y = Math.PI / 3;

      object.traverse((child) => {
        if ((child as THREE.Mesh).isMesh) {
          child.castShadow = true;
          child.receiveShadow = true;
        }
      });

      this.scene.add(object);
    });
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
      new THREE.BoxGeometry(350, 2, 200),
      new THREE.MeshPhysicalMaterial({
        color: 0xeeeeee,
        map: stoneTexture,
      })
    );

    platform.name = "Platform";
    platform.castShadow = true;
    platform.receiveShadow = true;

    this.scene.add(platform);
    this.program.controllers.physicsController.createRigidBodyBox(platform);
  }

  private renderWater() {
    const waterGeometry = new THREE.PlaneGeometry(10000, 10000);
    this.water = new Water(waterGeometry, {
      textureWidth: 512,
      textureHeight: 512,
      waterNormals: new THREE.TextureLoader().load(
        "assets/textures/waternormals.jpg",
        function (texture) {
          texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
        }
      ),
      sunDirection: new THREE.Vector3(),
      sunColor: 0xffffff,
      waterColor: 0x001e0f,
      distortionScale: 3.7,
      fog: this.scene.fog !== undefined,
    });

    this.water.rotation.x = -Math.PI / 2;
    this.scene.add(this.water);
  }

  private renderFallingItems() {
    const cube = new THREE.Mesh(
      new THREE.BoxGeometry(25, 25, 25),
      new THREE.MeshPhongMaterial({
        color: Math.random() * 0xffffff,
      })
    );

    cube.position.set(0, 150, 55);
    cube.castShadow = true;
    cube.receiveShadow = true;

    this.scene.add(cube);
    this.program.controllers.physicsController.createRigidBodyBox(cube, 2);

    const sphere = new THREE.Mesh(
      new THREE.SphereGeometry(10, 25, 25),
      new THREE.MeshPhongMaterial({
        color: Math.random() * 0xffffff,
      })
    );

    sphere.position.set(100, 150, 0);
    sphere.castShadow = true;
    sphere.receiveShadow = true;

    this.scene.add(sphere);
    this.program.controllers.physicsController.createRigidBodySphere(
      sphere,
      50
    );
  }
}
