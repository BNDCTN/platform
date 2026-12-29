import * as THREE from "three";
import GameObject from "@/core/GameObject";
import { Rect, centerOf } from "./layout";

const GLOW_COLOR = 0xfff1a8;
const MARGIN_METERS = 0.28;
/** Above the zone line and the floor names, below a rack's base. */
const HEIGHT_ABOVE_FLOOR_METERS = 0.05;
const THICKNESS_METERS = 0.02;
const OPACITY = { dimmest: 0.55, brightest: 0.95 };
const PULSES_PER_SECOND = 0.8;

/** A glowing pad under whichever rack the keys would act on right now. */
export default class ReachMarker extends GameObject {
  private readonly material = this.track(
    new THREE.MeshBasicMaterial({ color: GLOW_COLOR, transparent: true, depthWrite: false })
  );
  private readonly pad = new THREE.Mesh(
    this.trackGeometry(new THREE.BoxGeometry(1, THICKNESS_METERS, 1)),
    this.material
  );
  private pulseSeconds = 0;

  public init(): void {
    this.pad.visible = false;
    this.object3d.add(this.pad);
  }

  public update(deltaSeconds: number): void {
    this.pulseSeconds += deltaSeconds;
    const glow = 0.5 + 0.5 * Math.sin(this.pulseSeconds * PULSES_PER_SECOND * Math.PI * 2);
    this.material.opacity = THREE.MathUtils.lerp(OPACITY.dimmest, OPACITY.brightest, glow);
  }

  public mark(footprint: Rect | undefined): void {
    this.pad.visible = footprint !== undefined;
    if (!footprint) {
      return;
    }
    const center = centerOf(footprint);
    this.pad.position.set(center.x, HEIGHT_ABOVE_FLOOR_METERS, center.z);
    this.pad.scale.set(
      footprint.maxX - footprint.minX + MARGIN_METERS * 2,
      1,
      footprint.maxZ - footprint.minZ + MARGIN_METERS * 2
    );
  }
}
