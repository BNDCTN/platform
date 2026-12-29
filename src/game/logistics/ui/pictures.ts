import { STATE_COLORS } from "@/game/logistics/CylinderField";
import { BRASS } from "@/game/logistics/models/cylinder";
import { TRUCK_PAINT } from "@/game/logistics/models/truck";
import { cylinderFacets } from "./cylinderShape";
import { drawing, face } from "./dom";
import { Facet, Point, box, facesOf, flat, pointsAttribute } from "./facets";

const PICTURE_BOX_PIXELS = 48;
const STAR_BOX_PIXELS = 24;

const CALL_ORANGE = 0xef7d2d;
const PADLOCK_STEEL = 0x9aa6ad;
const PADLOCK_BODY = BRASS;
const KEYHOLE = 0x1f2f3a;
const LIT = 0.24;
const IN_SHADE = -0.2;
const DEEP_SHADE = -0.34;

const hexagon = (centerX: number, centerY: number, radius: number): Point[] =>
  Array.from({ length: 6 }, (_unused, corner): Point => {
    const angle = (corner * Math.PI) / 3;
    return [centerX + radius * Math.cos(angle), centerY + radius * Math.sin(angle)];
  });

const wheel = (centerX: number): Facet[] => [
  flat(hexagon(centerX, 38.5, 5.2), TRUCK_PAINT.tire),
  flat(hexagon(centerX, 38.5, 2.2), TRUCK_PAINT.bed),
];

/** The three states a cylinder goes through, which is the whole game in one picture. */
const THREE_STATES: readonly Facet[] = [
  ...cylinderFacets({ left: 3, top: 9, width: 12.5, height: 34 }, STATE_COLORS.empty, 0.06),
  ...cylinderFacets({ left: 32.5, top: 9, width: 12.5, height: 34 }, STATE_COLORS.inUse, 0.55),
  ...cylinderFacets({ left: 16.5, top: 2, width: 15, height: 44 }, STATE_COLORS.full, 1),
];

const ONE_CYLINDER: readonly Facet[] = cylinderFacets(
  { left: 15.5, top: 3, width: 17, height: 42 },
  STATE_COLORS.full,
  0.72
);

/** The supplier's truck from the side, cab to the west as it stands at the ramp. */
const TRUCK: readonly Facet[] = [
  flat(box(19.5, 21, 21, 29.5), TRUCK_PAINT.chassis),
  ...cylinderFacets({ left: 22.4, top: 9.5, width: 6.6, height: 20 }, STATE_COLORS.full, 1),
  ...cylinderFacets({ left: 30.2, top: 9.5, width: 6.6, height: 20 }, STATE_COLORS.full, 1),
  ...cylinderFacets({ left: 38, top: 9.5, width: 6.6, height: 20 }, STATE_COLORS.empty, 0.06),
  flat(box(21, 26.4, 46, 29.5), TRUCK_PAINT.chassis, 0.12),
  flat(box(19.5, 29.5, 46, 31.5), TRUCK_PAINT.bed),
  flat(box(3, 31.5, 46, 34.5), TRUCK_PAINT.chassis),
  flat(box(8, 13.5, 19, 31.5), TRUCK_PAINT.cab),
  flat(
    [
      [3.5, 22],
      [8, 13.5],
      [8, 31.5],
      [3.5, 31.5],
    ],
    TRUCK_PAINT.cab,
    LIT
  ),
  flat(box(3.5, 26.5, 19, 31.5), TRUCK_PAINT.cabBand),
  flat(box(10, 16, 17, 22.5), TRUCK_PAINT.glass),
  flat(
    [
      [4.7, 21.4],
      [7.3, 16.5],
      [7.3, 21.4],
    ],
    TRUCK_PAINT.glass,
    LIT
  ),
  flat(box(11, 11, 16, 13.5), TRUCK_PAINT.beacon),
  flat(box(3.5, 27.6, 5, 29.6), TRUCK_PAINT.lampGlass),
  flat(box(2, 33, 5, 36), TRUCK_PAINT.chassis, IN_SHADE),
  ...wheel(11.5),
  ...wheel(36.5),
];

const BELL: readonly Facet[] = [
  flat(
    [
      [24, 4.5],
      [27, 7],
      [27, 9.2],
      [21, 9.2],
      [21, 7],
    ],
    BRASS
  ),
  ...facesOf(
    [
      [21, 9.2],
      [27, 9.2],
      [33, 14],
      [33, 24],
      [15, 24],
      [15, 14],
    ],
    CALL_ORANGE
  ),
  ...facesOf(
    [
      [15, 24],
      [33, 24],
      [38.5, 31],
      [9.5, 31],
    ],
    CALL_ORANGE
  ),
  flat(box(9.5, 31, 38.5, 34.5), CALL_ORANGE, DEEP_SHADE),
  flat(
    [
      [19.6, 36],
      [28.4, 36],
      [26.2, 40.8],
      [21.8, 40.8],
    ],
    BRASS
  ),
];

const PADLOCK: readonly Facet[] = [
  flat(
    [
      [16, 21],
      [16, 14],
      [20, 15.4],
      [20, 21],
    ],
    PADLOCK_STEEL,
    LIT
  ),
  flat(
    [
      [16, 14],
      [20, 8.5],
      [22, 12.6],
      [20, 15.4],
    ],
    PADLOCK_STEEL,
    LIT / 2
  ),
  flat(
    [
      [20, 8.5],
      [28, 8.5],
      [26, 12.6],
      [22, 12.6],
    ],
    PADLOCK_STEEL
  ),
  flat(
    [
      [28, 8.5],
      [32, 14],
      [28, 15.4],
      [26, 12.6],
    ],
    PADLOCK_STEEL,
    IN_SHADE
  ),
  flat(
    [
      [32, 14],
      [32, 21],
      [28, 21],
      [28, 15.4],
    ],
    PADLOCK_STEEL,
    DEEP_SHADE
  ),
  ...facesOf(
    [
      [11.5, 20.5],
      [36.5, 20.5],
      [36.5, 38],
      [33.5, 41.5],
      [14.5, 41.5],
      [11.5, 38],
    ],
    PADLOCK_BODY
  ),
  flat(box(22.4, 27, 25.6, 34.5), KEYHOLE),
];

const PICTURES = {
  threeStates: THREE_STATES,
  cylinder: ONE_CYLINDER,
  truck: TRUCK,
  bell: BELL,
  padlock: PADLOCK,
} as const satisfies Record<string, readonly Facet[]>;

export type PictureName = keyof typeof PICTURES;

/** A picture in flat faces, shaded the way the game's models are. */
export function picture(name: PictureName): SVGSVGElement {
  return drawing(
    PICTURE_BOX_PIXELS,
    PICTURE_BOX_PIXELS,
    "logi-picture",
    ...PICTURES[name].map(({ corners, fill }) => face(pointsAttribute(corners), { fill }))
  );
}

const STAR = { points: 5, center: 12, centerDown: 12.7, tipRadius: 11.4, notchRadius: 5 };

const starCorner = (radius: number, step: number): Point => {
  const angle = -Math.PI / 2 + (step * Math.PI) / STAR.points;
  return [STAR.center + radius * Math.cos(angle), STAR.centerDown + radius * Math.sin(angle)];
};

/** A plain five-pointed star in one color, which is the stylesheet's, so earning it is a matter of one class. */
export function star(isEarned = false): SVGSVGElement {
  const corners = Array.from({ length: STAR.points * 2 }, (_unused, step) =>
    starCorner(step % 2 === 0 ? STAR.tipRadius : STAR.notchRadius, step)
  );
  return drawing(
    STAR_BOX_PIXELS,
    STAR_BOX_PIXELS,
    `logi-star${isEarned ? " is-earned" : ""}`,
    face(pointsAttribute(corners), { className: "logi-star-shape" })
  );
}
