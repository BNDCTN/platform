import { seededRandom } from "@/core/seededRandom";
import { drawing, face } from "./dom";
import { Point, pointsAttribute, shade } from "./facets";

/** The backdrop's own box: sixteen by nine, stretched to cover whatever the window is. */
const SHEET = { width: 160, height: 90 };
const CELLS = { across: 13, down: 8 };
/** How far a corner of the mesh may wander from its place on the grid, as a share of a cell. */
const CORNER_WANDER = 0.38;
/** Each face takes the paint at its height and then a little light or shade of its own. */
const FACE_LIGHT_SPREAD = 0.11;
const PAINT_AT_TOP = 0x2f6f7a;
const PAINT_AT_BOTTOM = 0x18303f;
const SEED = 20;

/**
 * Stands behind the screens where there is no floor to show: a sheet of flat
 * triangles, each catching the light a little differently, as the ground of
 * the game does.
 */
export function lowPolyBackdrop(): SVGSVGElement {
  const random = seededRandom(SEED);
  const cell = { width: SHEET.width / CELLS.across, height: SHEET.height / CELLS.down };
  const isOnRim = (column: number, row: number): boolean =>
    column === 0 || row === 0 || column === CELLS.across || row === CELLS.down;

  const corners: Point[][] = Array.from({ length: CELLS.down + 1 }, (_unusedRow, row) =>
    Array.from({ length: CELLS.across + 1 }, (_unusedColumn, column): Point => {
      const wander = isOnRim(column, row) ? 0 : CORNER_WANDER;
      return [
        (column + (random() * 2 - 1) * wander) * cell.width,
        (row + (random() * 2 - 1) * wander) * cell.height,
      ];
    })
  );

  const faces = Array.from({ length: CELLS.down }, (_unusedRow, row) =>
    Array.from({ length: CELLS.across }, (_unusedColumn, column) => {
      const [northWest, northEast] = [corners[row][column], corners[row][column + 1]];
      const [southWest, southEast] = [corners[row + 1][column], corners[row + 1][column + 1]];
      return [
        [northWest, northEast, southWest],
        [northEast, southEast, southWest],
      ].map((triangle) =>
        face(pointsAttribute(triangle), { fill: paintAt(triangle, random() * 2 - 1) })
      );
    })
  ).flat(2);

  const sheet = drawing(SHEET.width, SHEET.height, "logi-backdrop", ...faces);
  sheet.setAttribute("preserveAspectRatio", "xMidYMid slice");
  return sheet;
}

function paintAt(triangle: readonly Point[], light: number): string {
  const middleY = triangle.reduce((sum, [, y]) => sum + y, 0) / triangle.length;
  return shade(mixed(PAINT_AT_TOP, PAINT_AT_BOTTOM, middleY / SHEET.height), light * FACE_LIGHT_SPREAD);
}

function mixed(from: number, to: number, share: number): number {
  return [16, 8, 0].reduce((paint, shift) => {
    const [start, end] = [(from >> shift) & 255, (to >> shift) & 255];
    return paint | (Math.round(start + (end - start) * share) << shift);
  }, 0);
}
