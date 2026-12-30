import * as THREE from "three";
import GameObject from "@/core/GameObject";
import type CameraSystem from "@/core/systems/CameraSystem";
import { OVERLAY_LAYER, OVERLAY_RENDER_ORDER } from "@/game/flight/constants";
import type Target from "./Target";

const MOST_MARKERS = 12;
const TEXTURE_PIXELS = 96;
const MARKER_COLOR = "#ff6a3d";
const SMALLEST_SHARE_OF_VIEW_HEIGHT = 0.045;
const CLEARANCE_AROUND_TARGET = 1.5;

/** Drawn in the scene rather than over the page, so the brackets stay on the target while the camera swings. */
export default class TargetMarkers extends GameObject {
  public targets: readonly Target[] = [];

  private readonly sprites: THREE.Sprite[] = [];
  private readonly cameraPosition = new THREE.Vector3();

  constructor(private readonly cameras: CameraSystem) {
    super();
  }

  public init(): void {
    const texture = this.trackTexture(new THREE.CanvasTexture(paintBrackets()));
    texture.colorSpace = THREE.SRGBColorSpace;
    const material = this.track(
      new THREE.SpriteMaterial({
        map: texture,
        transparent: true,
        depthTest: false,
        depthWrite: false,
        sizeAttenuation: false,
        toneMapped: false,
        fog: false,
      })
    );
    for (let i = 0; i < MOST_MARKERS; i += 1) {
      const sprite = new THREE.Sprite(material);
      sprite.layers.set(OVERLAY_LAYER);
      sprite.frustumCulled = false;
      sprite.renderOrder = OVERLAY_RENDER_ORDER;
      sprite.visible = false;
      this.sprites.push(sprite);
      this.object3d.add(sprite);
    }
  }

  public update(): void {
    const camera = this.cameras.camera;
    camera.getWorldPosition(this.cameraPosition);
    // without size attenuation a sprite is drawn as if it stood one meter from the camera
    const viewHeightAtOneMeter = 2 * Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2);
    const smallest = SMALLEST_SHARE_OF_VIEW_HEIGHT * viewHeightAtOneMeter;

    this.sprites.forEach((sprite, index) => {
      const target = this.targets[index];
      sprite.visible = target !== undefined && target.health.isAlive;
      if (!target || !sprite.visible) {
        return;
      }
      sprite.position.copy(target.hitCenter);
      const distance = Math.max(1, this.cameraPosition.distanceTo(target.hitCenter));
      const sizeOfTargetAtOneMeter =
        (2 * target.kind.hitRadiusMeters * CLEARANCE_AROUND_TARGET) / distance;
      sprite.scale.setScalar(Math.max(smallest, sizeOfTargetAtOneMeter));
    });
  }
}

function paintBrackets(): HTMLCanvasElement {
  const canvas = document.createElement("canvas");
  canvas.width = TEXTURE_PIXELS;
  canvas.height = TEXTURE_PIXELS;
  const context = canvas.getContext("2d");
  if (!context) {
    return canvas;
  }
  const inset = 8;
  const far = TEXTURE_PIXELS - inset;
  const arm = TEXTURE_PIXELS * 0.24;
  context.strokeStyle = MARKER_COLOR;
  context.lineWidth = 5;
  context.lineCap = "square";
  context.shadowColor = "rgba(0, 0, 0, 0.6)";
  context.shadowBlur = 3;

  const corners: ReadonlyArray<readonly [number, number, number, number]> = [
    [inset, inset, 1, 1],
    [far, inset, -1, 1],
    [far, far, -1, -1],
    [inset, far, 1, -1],
  ];
  corners.forEach(([x, y, alongX, alongY]) => {
    context.beginPath();
    context.moveTo(x + alongX * arm, y);
    context.lineTo(x, y);
    context.lineTo(x, y + alongY * arm);
    context.stroke();
  });
  return canvas;
}
