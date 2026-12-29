import { STATE_COLORS } from "@/game/logistics/CylinderField";
import type { CylinderState } from "@/game/logistics/model/Cylinder";
import { CYLINDER_BOX, cylinderFacets } from "./cylinderShape";
import { drawing, face } from "./dom";
import { pointsAttribute } from "./facets";

/** A cylinder's state, or cylinders of every state counted together. */
export type GaugeKind = CylinderState | "any";

/** Every state at once has no color of its own, so it takes the blue of the hospital's signs. */
const EVERY_STATE_PAINT = 0x5f9fd0;
const GAUGE_PAINT: Record<GaugeKind, number> = { ...STATE_COLORS, any: EVERY_STATE_PAINT };

/** The game's cylinder in flat faces: the state is its color, the gas left how high the color stands, 0 to 1. */
export function cylinderGauge(kind: GaugeKind, fillShare: number): SVGSVGElement {
  const whole = { left: 0, top: 0, ...CYLINDER_BOX };
  return drawing(
    CYLINDER_BOX.width,
    CYLINDER_BOX.height,
    `logi-cyl is-${kind}`,
    ...cylinderFacets(whole, GAUGE_PAINT[kind], fillShare).map(({ corners, fill }) =>
      face(pointsAttribute(corners), { fill })
    )
  );
}
