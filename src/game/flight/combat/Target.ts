import * as THREE from "three";
import Health from "@/core/Health";
import LowPolyObject from "@/core/lowpoly/LowPolyObject";
import type { Triple } from "@/core/lowpoly/lowPoly";
import type { TargetKind } from "./targetKinds";
import { chartFrameAt, fromChart } from "@/game/flight/planet";

export interface Mooring {
  kind: "moored";
  at: Triple;
  swayMeters: number;
}

export interface Circuit {
  kind: "circuit";
  center: Triple;
  radiusMeters: number;
  speedMps: number;
  startDegrees: number;
  clockwise?: boolean;
  bankDegrees?: number;
}

export type Route = Mooring | Circuit;

const SWAY_PERIOD_SECONDS = 9;
/** The axes sway at different rates, so a moored target never retraces a line. */
const SWAY = { verticalRate: 0.7, lateralRate: 0.9, verticalShare: 0.5 };

/**
 * Something to shoot. It has no rigid body: nothing here pushes or is pushed,
 * and a round moving a kilometer a second is tested against its sphere by
 * hand, which a physics step would tunnel straight past.
 */
export default class Target extends LowPolyObject {
  public readonly health: Health;
  /** World position of the sphere rounds are tested against. */
  public readonly hitCenter = new THREE.Vector3();
  public readonly velocity = new THREE.Vector3();

  private elapsedSeconds = 0;
  private readonly uprightHere = new THREE.Quaternion();

  constructor(
    public readonly kind: TargetKind,
    private readonly route: Route
  ) {
    super();
    this.health = new Health(kind.hitPoints);
  }

  public init(): void {
    this.object3d.add(this.assemble(this.kind.parts, { castsShadows: false }).root);
    this.object3d.rotation.order = "YXZ";
    this.followRoute();
  }

  public update(deltaSeconds: number): void {
    this.elapsedSeconds += deltaSeconds;
    this.followRoute();
  }

  private followRoute(): void {
    if (this.route.kind === "moored") {
      this.hangAt(this.route);
    } else {
      this.rideCircuit(this.route);
    }
    this.standOnThePlanet();
  }

  /** A route is laid out on the chart, y up; this carries where it has got to onto the planet. */
  private standOnThePlanet(): void {
    const { x, y, z } = this.object3d.position;
    fromChart(x, y, z, this.object3d.position);
    chartFrameAt(this.object3d.position, this.uprightHere);
    this.object3d.quaternion.premultiply(this.uprightHere);
    this.velocity.applyQuaternion(this.uprightHere);
    this.hitCenter
      .set(0, this.kind.hitCenterHeightMeters, 0)
      .applyQuaternion(this.uprightHere)
      .add(this.object3d.position);
  }

  private hangAt({ at, swayMeters }: Mooring): void {
    const phase = (this.elapsedSeconds / SWAY_PERIOD_SECONDS) * Math.PI * 2 + at[0];
    this.object3d.position.set(
      at[0] + Math.sin(phase) * swayMeters,
      at[1] + Math.sin(phase * SWAY.verticalRate) * swayMeters * SWAY.verticalShare,
      at[2] + Math.cos(phase * SWAY.lateralRate) * swayMeters
    );
    this.object3d.rotation.set(0, 0, 0);
    this.velocity.set(0, 0, 0);
  }

  private rideCircuit(circuit: Circuit): void {
    const { center, radiusMeters, speedMps, startDegrees, clockwise = false, bankDegrees = 0 } =
      circuit;
    const direction = clockwise ? 1 : -1;
    const angle =
      THREE.MathUtils.degToRad(startDegrees) +
      (direction * speedMps * this.elapsedSeconds) / radiusMeters;

    this.object3d.position.set(
      center[0] + Math.cos(angle) * radiusMeters,
      center[1],
      center[2] + Math.sin(angle) * radiusMeters
    );
    this.velocity.set(-Math.sin(angle), 0, Math.cos(angle)).multiplyScalar(direction * speedMps);
    // the model's front is +z
    this.object3d.rotation.set(
      0,
      Math.atan2(this.velocity.x, this.velocity.z),
      direction * THREE.MathUtils.degToRad(bankDegrees)
    );
  }
}
