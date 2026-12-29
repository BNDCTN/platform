import * as THREE from "three";
import { CAMERA } from "./constants";

/** Twice the size it is shown at: text stays crisp on a dense screen and when the sign pops larger. */
const CANVAS_PIXELS_PER_SCREEN_PIXEL = 2;
/** Above the floor captions and everything else that is see-through. */
const DRAWN_AFTER_THE_FLOOR = 10;

export type Painter = (context: CanvasRenderingContext2D) => void;

/**
 * A painted picture pinned to a point of the floor that keeps its size on
 * screen however far the camera stands, so it reads the same in the overview
 * as up close. It lives in the scene rather than over the page: the game's
 * update runs before the camera's, so anything projected through the camera
 * by hand would trail the scene by a frame.
 */
export default class ScreenSizedSprite {
  public readonly sprite: THREE.Sprite;
  public readonly texture: THREE.CanvasTexture;
  public readonly material: THREE.SpriteMaterial;

  private readonly context: CanvasRenderingContext2D | null;
  private paintedReading?: string;

  constructor(
    private readonly widthPixels: number,
    private readonly heightPixels: number
  ) {
    const canvas = document.createElement("canvas");
    canvas.width = widthPixels * CANVAS_PIXELS_PER_SCREEN_PIXEL;
    canvas.height = heightPixels * CANVAS_PIXELS_PER_SCREEN_PIXEL;
    this.context = canvas.getContext("2d");
    this.context?.scale(CANVAS_PIXELS_PER_SCREEN_PIXEL, CANVAS_PIXELS_PER_SCREEN_PIXEL);

    this.texture = new THREE.CanvasTexture(canvas);
    this.texture.colorSpace = THREE.SRGBColorSpace;
    this.material = new THREE.SpriteMaterial({
      map: this.texture,
      transparent: true,
      // a sign is never hidden by the wall or the person it happens to stand behind
      depthTest: false,
      depthWrite: false,
      sizeAttenuation: false,
      toneMapped: false,
      fog: false,
    });
    this.sprite = new THREE.Sprite(this.material);
    this.sprite.renderOrder = DRAWN_AFTER_THE_FLOOR;
    // three culls by the pinned point alone, which would drop a sign whose point has just left the picture
    this.sprite.frustumCulled = false;
    this.sprite.visible = false;
  }

  /**
   * `reading` is everything the painter draws from, as text: the canvas is
   * repainted and sent to the graphics card only when it differs from last time.
   */
  public paint(reading: string, painter: Painter): void {
    if (!this.context || reading === this.paintedReading) {
      return;
    }
    this.paintedReading = reading;
    this.context.clearRect(0, 0, this.widthPixels, this.heightPixels);
    painter(this.context);
    this.texture.needsUpdate = true;
  }

  /** The point of the picture that sits on the pinned point, in pixels from its top left corner. */
  public pinAt(xPixels: number, yPixels: number): void {
    this.sprite.center.set(xPixels / this.widthPixels, 1 - yPixels / this.heightPixels);
  }

  /** `magnification` 1 shows the picture pixel for pixel as it was painted. */
  public fitTo(viewportHeightPixels: number, magnification = 1): void {
    if (viewportHeightPixels <= 0) {
      return;
    }
    // without size attenuation three draws a sprite as if it stood one meter from the camera
    const metersPerPixel =
      (2 * Math.tan(THREE.MathUtils.degToRad(CAMERA.fieldOfViewDegrees) / 2)) / viewportHeightPixels;
    this.sprite.scale.set(
      this.widthPixels * metersPerPixel * magnification,
      this.heightPixels * metersPerPixel * magnification,
      1
    );
  }
}
