export type Point = readonly [x: number, y: number];

/** One flat face of a picture: a polygon in a single color, as on the game's models. */
export interface Facet {
  corners: readonly Point[];
  fill: string;
}

type Axis = 0 | 1;
const ACROSS: Axis = 0;
const DOWN: Axis = 1;

/**
 * How a solid seen from the side is split into the faces that catch the light
 * differently: the light comes from the upper left, so the left third is lit,
 * the right quarter is in shade and the rest shows the paint as it is.
 */
const FACES_ACROSS: ReadonlyArray<{ from: number; to: number; light: number }> = [
  { from: 0, to: 0.36, light: 0.24 },
  { from: 0.36, to: 0.74, light: 0 },
  { from: 0.74, to: 1, light: -0.2 },
];

/** A paint color moved toward white (light above 0) or toward black (below 0). */
export function shade(paint: number, light: number): string {
  const toward = light > 0 ? 255 : 0;
  const share = Math.abs(light);
  const channels = [16, 8, 0].map((shift) => {
    const channel = (paint >> shift) & 255;
    return Math.round(channel + (toward - channel) * share);
  });
  return `rgb(${channels.join(" ")})`;
}

export function flat(corners: readonly Point[], paint: number, light = 0): Facet {
  return { corners, fill: shade(paint, light) };
}

export function box(left: number, top: number, right: number, bottom: number): Point[] {
  return [
    [left, top],
    [right, top],
    [right, bottom],
    [left, bottom],
  ];
}

/** A convex outline cut into lit, plain and shaded faces, left to right. */
export function facesOf(corners: readonly Point[], paint: number): Facet[] {
  const xs = corners.map(([x]) => x);
  const left = Math.min(...xs);
  const width = Math.max(...xs) - left;
  return FACES_ACROSS.map(({ from, to, light }) =>
    flat(keptBetween(corners, ACROSS, left + from * width, left + to * width), paint, light)
  );
}

/** What is left of a convex outline below a level line. */
export function below(corners: readonly Point[], y: number): Point[] {
  return cutAt(corners, DOWN, y, 1);
}

export function pointsAttribute(corners: readonly Point[]): string {
  return corners.map(([x, y]) => `${rounded(x)},${rounded(y)}`).join(" ");
}

/** SVG path data, which a canvas reads too. */
export function outlineThrough(corners: readonly Point[]): string {
  return `M${corners.map(([x, y]) => `${rounded(x)} ${rounded(y)}`).join("L")}Z`;
}

function keptBetween(corners: readonly Point[], axis: Axis, low: number, high: number): Point[] {
  return cutAt(cutAt(corners, axis, low, 1), axis, high, -1);
}

/** Sutherland-Hodgman against one straight line: keeps what lies on the given side of it. */
function cutAt(corners: readonly Point[], axis: Axis, at: number, side: 1 | -1): Point[] {
  const isKept = (corner: Point): boolean => (corner[axis] - at) * side >= 0;
  return corners.flatMap((corner, index) => {
    const next = corners[(index + 1) % corners.length];
    return [
      ...(isKept(corner) ? [corner] : []),
      ...(isKept(corner) !== isKept(next) ? [crossing(corner, next, axis, at)] : []),
    ];
  });
}

function crossing(from: Point, to: Point, axis: Axis, at: number): Point {
  const share = (at - from[axis]) / (to[axis] - from[axis]);
  return [from[0] + (to[0] - from[0]) * share, from[1] + (to[1] - from[1]) * share];
}

function rounded(value: number): number {
  return Math.round(value * 100) / 100;
}
