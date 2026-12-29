import * as THREE from "three";
import LowPolyObject from "@/core/lowpoly/LowPolyObject";
import { BLASTER, BLASTER_MUZZLE, MUZZLE_FLASH } from "@/game/shooter/models/blaster";

/** Where the hand holds it, from the eye: right, down, and forward along the camera's -z. */
const HOLD_OFFSET = new THREE.Vector3(0.23, -0.2, -0.55);
/** Turned slightly inward, so the barrel points at the crosshair rather than past it. */
const HOLD_TOE_IN_DEGREES = 4;

const KICK_BACK_METERS = 0.05;
const KICK_UP_DEGREES = 9;
/** Time constant of the settle, well inside the gap between two shots. */
const RECOIL_RECOVERY_SECONDS = 0.06;
const FLASH_SECONDS = 0.05;

const SWAYS_PER_SECOND = 0.4;
const SWAY_METERS = 0.004;

export default class Blaster extends LowPolyObject {
  /** Fixed to the camera. The muzzle hangs off this, so recoil never moves where rounds start. */
  private readonly hold = new THREE.Group();
  /** The part that kicks and sways. */
  private readonly weapon = new THREE.Group();
  private readonly muzzle = new THREE.Object3D();
  private readonly flash = new THREE.Group();

  private recoil = 0;
  private flashSecondsLeft = 0;
  private swayPhase = 0;

  /**
   * A view model has to ride the camera itself: the camera rig runs after every
   * entity update, so following it from `update` would trail a frame behind and
   * swim whenever the player moves.
   */
  constructor(private readonly camera: THREE.Object3D) {
    super();
  }

  public init(): void {
    const unshadowed = { castsShadows: false };
    this.weapon.add(this.assemble(BLASTER, unshadowed).root);

    this.flash.add(this.assemble(MUZZLE_FLASH, unshadowed).root);
    this.flash.position.set(...BLASTER_MUZZLE);
    this.flash.visible = false;
    this.weapon.add(this.flash);

    this.muzzle.position.set(...BLASTER_MUZZLE);
    this.hold.position.copy(HOLD_OFFSET);
    this.hold.rotation.y = THREE.MathUtils.degToRad(HOLD_TOE_IN_DEGREES);
    this.hold.add(this.weapon, this.muzzle);
    this.camera.add(this.hold);
  }

  public update(deltaSeconds: number): void {
    this.recoil *= Math.exp(-deltaSeconds / RECOIL_RECOVERY_SECONDS);
    this.swayPhase += deltaSeconds * SWAYS_PER_SECOND;
    this.flashSecondsLeft = Math.max(0, this.flashSecondsLeft - deltaSeconds);

    this.weapon.position.set(
      0,
      SWAY_METERS * Math.sin(this.swayPhase * Math.PI * 2),
      KICK_BACK_METERS * this.recoil
    );
    this.weapon.rotation.x = THREE.MathUtils.degToRad(KICK_UP_DEGREES) * this.recoil;
    this.flash.visible = this.flashSecondsLeft > 0;
  }

  public dispose(): void {
    this.camera.remove(this.hold);
    super.dispose();
  }

  public kick(): void {
    this.recoil = 1;
    this.flashSecondsLeft = FLASH_SECONDS;
    // a different roll each shot, or the flash reads as a sprite stuck to the barrel
    this.flash.rotation.z = Math.random() * Math.PI * 2;
  }

  public muzzlePosition(target: THREE.Vector3): THREE.Vector3 {
    return this.muzzle.getWorldPosition(target);
  }
}
