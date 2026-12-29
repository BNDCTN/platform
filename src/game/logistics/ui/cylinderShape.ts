import { BRASS, SHELL_GRAY } from "@/game/logistics/models/cylinder";
import { Facet, Point, below, facesOf, flat, outlineThrough } from "./facets";

export interface Box {
  left: number;
  top: number;
  width: number;
  height: number;
}

/** The box the parts below are drawn in: a cylinder about two and a half times as tall as it is wide. */
export const CYLINDER_BOX = { width: 10, height: 24 };

/**
 * The cylinder of the game seen from the side, as the model has it: a hand
 * wheel on a stem, a shoulder that narrows to the neck and a straight shell.
 * Every cylinder on screen is drawn from these, so the menus' pictures, the
 * tally and the cart's readout cannot drift apart.
 */
const CYLINDER_PARTS = {
  wheel: [
    [2.4, 0],
    [7.6, 0],
    [7.6, 1.5],
    [2.4, 1.5],
  ],
  stem: [
    [4, 1.5],
    [6, 1.5],
    [6, 3.4],
    [4, 3.4],
  ],
  shoulder: [
    [3.2, 3.4],
    [6.8, 3.4],
    [10, 7.4],
    [0, 7.4],
  ],
  shell: [
    [0, 7.4],
    [10, 7.4],
    [10, 23],
    [9, 24],
    [1, 24],
    [0, 23],
  ],
} as const satisfies Record<string, readonly Point[]>;

type CylinderPart = keyof typeof CYLINDER_PARTS;

const SHELL_TOP = CYLINDER_PARTS.shell[0][1];
const WHEEL_IN_SHADE = -0.22;
/** The bare shell is a little thinner than the sleeve of gas that stands in front of it, as on the model. */
const SHELL_WIDTH_SHARE = 0.84;

/** The silhouette in one color, as path data. */
export function cylinderOutline(box: Box): string {
  return (Object.keys(CYLINDER_PARTS) as CylinderPart[])
    .map((part) => outlineThrough(cornersIn(CYLINDER_PARTS[part], box)))
    .join("");
}

/**
 * The cylinder in flat faces, painted as the model is: the shoulder and the
 * sleeve take the color of the state, and the sleeve stands as high as the
 * gas left, 0 to 1, with the gray shell showing above it.
 */
export function cylinderFacets(box: Box, paint: number, fillShare: number): Facet[] {
  const part = (name: CylinderPart): Point[] => cornersIn(CYLINDER_PARTS[name], box);
  const gasTop = CYLINDER_BOX.height - fillShare * (CYLINDER_BOX.height - SHELL_TOP);
  const sleeve = cornersIn(below(CYLINDER_PARTS.shell, gasTop), box);

  return [
    ...facesOf(narrowed(part("shell"), box), SHELL_GRAY),
    ...(fillShare > 0 ? facesOf(sleeve, paint) : []),
    ...facesOf(part("shoulder"), paint),
    flat(part("stem"), BRASS),
    flat(part("wheel"), BRASS, WHEEL_IN_SHADE),
  ];
}

function cornersIn(corners: readonly Point[], box: Box): Point[] {
  return corners.map(([x, y]) => [
    box.left + (x / CYLINDER_BOX.width) * box.width,
    box.top + (y / CYLINDER_BOX.height) * box.height,
  ]);
}

function narrowed(corners: readonly Point[], box: Box): Point[] {
  const middle = box.left + box.width / 2;
  return corners.map(([x, y]) => [middle + (x - middle) * SHELL_WIDTH_SHARE, y]);
}
