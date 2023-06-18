import * as THREE from "three";
import Program from "program";
import BaseController from "../base";
import CameraControl from "./controls/CameraControl";

export default class CameraController extends BaseController {
  public readonly cameraControl: CameraControl;

  constructor(private readonly program: Program) {
    super();
    this.cameraControl = new CameraControl(new THREE.Vector3(200, 120, 0));
  }

  public update(time: number) {
    this.cameraControl.update();
  }
}
