import * as THREE from "three";
import LightingControl from "../lighting/LightingControl";
import LandscapeControl from "../landscape/LandscapeControl";
import CameraControl from "../camera/CameraControl";

class SceneControl {
  private lightingControl: LightingControl;
  private landscapeControl: LandscapeControl;

  public readonly scene = new THREE.Scene();
  public readonly cameraControl = new CameraControl(
    new THREE.Vector3(1.82, 0.75, 2.09)
  );

  constructor() {
    this.lightingControl = new LightingControl(this.scene);
    this.landscapeControl = new LandscapeControl(this.scene);
    this.scene.add(new THREE.AmbientLight(0xffffff));
  }

  public update(time: number) {
    this.cameraControl.update();
  }
}

export default SceneControl;
