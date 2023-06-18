import * as THREE from "three";
import Program from "program";
import BaseController from "../base";
import CameraControl from "./controls/CameraControl";

export default class CameraController extends BaseController {
  public readonly cameraControl: CameraControl;

  constructor(private readonly program: Program) {
    super();
    this.cameraControl = new CameraControl(new THREE.Vector3(99, 8.5, 168));
  }

  public initialize(): void {
    this.cameraControl.phi = 4.276592653589788;
    this.cameraControl.theta = 1.4598670779051608;
  }

  public update(time: number) {
    this.cameraControl.update();
  }
}
