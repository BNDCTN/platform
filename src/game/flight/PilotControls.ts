import * as THREE from "three";
import type InputSystem from "@/core/systems/InputSystem";
import type { FlightControls } from "./FlightModel";

/** From center to full deflection. */
const STICK_TRAVEL_PIXELS = 220;
const RECENTER_PER_SECOND = 9;
/**
 * A key walks the stick to its stop instead of slamming it: at 300 degrees a
 * second of roll, ailerons thrown hard over at once could not be flown level.
 */
const KEY_SECONDS = { toStop: 0.3, toCenter: 0.12 };

export default class PilotControls implements FlightControls {
  public pitch = 0;
  public roll = 0;
  public yaw = 0;
  /** x = roll right, y = nose up, each -1..1. */
  public readonly mouseStick = new THREE.Vector2();
  public keySecondsToStop = KEY_SECONDS.toStop;
  public keySecondsToCenter = KEY_SECONDS.toCenter;

  /** x = roll right, y = nose up, z = yaw right. */
  private readonly keyStick = new THREE.Vector3();

  constructor(private readonly input: InputSystem) {}

  public get isGripped(): boolean {
    return this.input.isDown("stickGrip");
  }

  public get limiterOff(): boolean {
    return this.input.isDown("limiterOff");
  }

  /** Per rendered frame, not per fixed step: mouse travel arrives per frame. */
  public update(deltaSeconds: number): void {
    if (this.isGripped) {
      // pulling the mouse back pulls the nose up, like a stick
      this.mouseStick.x += this.input.mouseDeltaX / STICK_TRAVEL_PIXELS;
      this.mouseStick.y += this.input.mouseDeltaY / STICK_TRAVEL_PIXELS;
      this.mouseStick.clampScalar(-1, 1);
    } else {
      this.mouseStick.multiplyScalar(Math.exp(-RECENTER_PER_SECOND * deltaSeconds));
    }

    this.keyStick.set(
      this.walked(this.keyStick.x, this.input.axis("rollRight", "rollLeft"), deltaSeconds),
      this.walked(this.keyStick.y, this.input.axis("pitchUp", "pitchDown"), deltaSeconds),
      this.walked(this.keyStick.z, this.input.axis("yawRight", "yawLeft"), deltaSeconds)
    );

    this.pitch = clampToStops(this.keyStick.y + this.mouseStick.y);
    this.roll = clampToStops(this.keyStick.x + this.mouseStick.x);
    this.yaw = this.keyStick.z;
  }

  public center(): void {
    this.mouseStick.set(0, 0);
    this.keyStick.set(0, 0, 0);
    this.pitch = 0;
    this.roll = 0;
    this.yaw = 0;
  }

  private walked(deflection: number, heldToward: number, deltaSeconds: number): number {
    const secondsOfFullTravel = heldToward === 0 ? this.keySecondsToCenter : this.keySecondsToStop;
    const farthest = secondsOfFullTravel > 0 ? deltaSeconds / secondsOfFullTravel : Infinity;
    return deflection + THREE.MathUtils.clamp(heldToward - deflection, -farthest, farthest);
  }
}

function clampToStops(deflection: number): number {
  return THREE.MathUtils.clamp(deflection, -1, 1);
}
