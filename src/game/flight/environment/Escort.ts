import * as THREE from "three";
import LowPolyObject from "@/core/lowpoly/LowPolyObject";
import { Part, ball, box, prism } from "@/core/lowpoly/lowPoly";
import type PhysicsSystem from "@/core/systems/PhysicsSystem";
import { placeOnChart } from "@/game/flight/planet";

const PAINT = {
  hull: 0x66707a,
  superstructure: 0x848d95,
  dark: 0x3b4046,
  glass: 0x16222b,
  antifouling: 0x6e2a22,
  radome: 0xe9ebe6,
  helipad: 0x4a5158,
};

const HULL_LENGTH = 110;
const HULL_BEAM = 17;
const BOW_LENGTH_SHARE = 2.2;
/** A three-sided prism this big has a back edge as wide as the hull. */
const BOW_RADIUS = HULL_BEAM / 2 / Math.sin(Math.PI / 3);
const HULL_FRONT_Z = HULL_LENGTH / 2 - 8;
const BOW_CENTER_Z = HULL_FRONT_Z + (BOW_RADIUS / 2) * BOW_LENGTH_SHARE;

/** Bow toward +z, origin amidships on the waterline. */
const DESTROYER: readonly Part[] = [
  { shape: box(HULL_BEAM, 8, HULL_LENGTH), at: [0, 2, -8], color: PAINT.hull, role: "solid" },
  { shape: prism(3, BOW_RADIUS, 8), at: [0, 2, BOW_CENTER_Z], stretch: [1, 1, BOW_LENGTH_SHARE], color: PAINT.hull, role: "solid" },
  { shape: box(HULL_BEAM - 0.4, 2.4, HULL_LENGTH), at: [0, -3, -8], color: PAINT.antifouling },
  { shape: box(14, 7, 26), at: [0, 9.5, 20], color: PAINT.superstructure, role: "solid" },
  { shape: box(12, 4, 12), at: [0, 15, 25], color: PAINT.superstructure, role: "solid" },
  { shape: box(12.3, 1.3, 12.3), at: [0, 15.6, 25], color: PAINT.glass },
  { shape: prism(4, 1.3, 14, 0.5), at: [0, 24, 17], color: PAINT.dark },
  { shape: box(8, 0.4, 0.4), at: [0, 27, 17], color: PAINT.dark },
  { shape: ball(1.6, 1), at: [0, 18.6, 27], color: PAINT.radome },
  { shape: box(7, 8, 8), at: [0, 10, -4], color: PAINT.superstructure },
  { shape: box(5, 2, 6), at: [0, 15, -4], color: PAINT.dark },
  { shape: box(7, 8, 8), at: [0, 10, -24], color: PAINT.superstructure },
  { shape: box(5, 2, 6), at: [0, 15, -24], color: PAINT.dark },
  { shape: box(13, 5, 18), at: [0, 8.5, -40], color: PAINT.superstructure },
  { shape: box(15, 0.3, 20), at: [0, 6.2, -52], color: PAINT.helipad },
  { shape: box(4.5, 2.6, 5.5), at: [0, 7.3, 46], color: PAINT.superstructure },
  { shape: prism(5, 0.22, 7), at: [0, 8.2, 51.5], tiltDegrees: [82, 0, 0], color: PAINT.dark },
  { shape: box(8, 1.2, 9), at: [0, 6.6, 36], color: PAINT.dark },
];

export default class Escort extends LowPolyObject {
  constructor(
    private readonly physics: PhysicsSystem,
    private readonly chartX: number,
    private readonly chartZ: number,
    /** 0 points the bow at the chart's +z, 90 at its +x. */
    private readonly headingDegrees: number
  ) {
    super();
  }

  public init(): void {
    const ship = this.assemble(DESTROYER, { castsShadows: false });
    // the root stays unturned, as the physics system needs it; the model stands up and turns inside
    placeOnChart(ship.root, this.chartX, 0, this.chartZ, THREE.MathUtils.degToRad(this.headingDegrees));
    this.object3d.position.copy(ship.root.position);
    ship.root.position.set(0, 0, 0);
    this.object3d.add(ship.root);

    if (ship.solid) {
      this.trackBody(
        this.physics,
        this.physics.createCompoundBoxBody(this.object3d, [ship.solid], { entity: this })
      );
    }
  }
}
