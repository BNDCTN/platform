import * as THREE from "three";
import LowPolyObject, { Placement } from "@/core/lowpoly/LowPolyObject";
import { Part, roleOf } from "@/core/lowpoly/lowPoly";

/**
 * Scenery drawn as many copies of a few models. `scatter` paints a whole table
 * with one material, so a model with a lit screen or lamp is scattered twice:
 * its `glow` parts apart from the rest.
 */
export default abstract class InstancedScenery extends LowPolyObject {
  protected copiesOf(
    parts: readonly Part[],
    placements: readonly Placement[],
    castsShadows: boolean
  ): THREE.InstancedMesh[] {
    const lit = parts.filter((part) => roleOf(part) !== "glow");
    const glowing = parts.filter((part) => roleOf(part) === "glow");
    return [
      this.scatter(lit, placements, { castsShadows }),
      ...(glowing.length === 0
        ? []
        : [this.scatter(glowing, placements, { castsShadows: false, material: this.glow })]),
    ];
  }
}
