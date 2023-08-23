import * as THREE from "three";
import Program from "program";
import BaseController from "../base";
import CameraControl from "./controls/CameraControl";

export default class CameraController extends BaseController {
  private readonly fov = 60;
  private readonly aspect = innerWidth / innerHeight;
  private readonly near = 0.1;
  private readonly far = 10000;

  public readonly cameraControl: any = {};

  constructor(private readonly program: Program) {
    super();
    // this.cameraControl.camera = new THREE.PerspectiveCamera(
    //   this.fov,
    //   this.aspect,
    //   this.near,
    //   this.far
    // );
    this.cameraControl = new CameraControl(new THREE.Vector3(99, 8.5, 168));
  }

  public set static(value: boolean) {
    // this.cameraControl.static = value;
  }

  public set velocity(value: number) {
    // this.cameraControl.velocity = value;
  }

  public get velocity() {
    // return this.cameraControl.velocity;
    return 0;
  }

  public set flyMode(value: boolean) {
    // this.cameraControl.flyMode = value;
  }

  public get flyMode() {
    // return this.cameraControl.flyMode;
    return false;
  }

  public initialize(): void {
    this.cameraControl.phi = 4.276592653589788;
    this.cameraControl.theta = 1.4598670779051608;
  }

  public update(time: number) {
    this.cameraControl.update();
  }
}
