import * as THREE from "three";
import {
  DECK_BOW_X,
  DECK_CORNERS_X,
  DECK_LENGTH,
  DECK_PORT_Z,
  DECK_STERN_X,
  DECK_THICKNESS,
  DECK_TOP_Y,
  DECK_WIDTH,
  HULL,
  PORT_EDGE,
  STARBOARD_EDGE,
  portEdgeAt,
  starboardEdgeAt,
} from "@/game/flight/deckLayout";

/** Stations closer than this keep the long flat sides from reading as one slab. */
const WIDEST_STATION_SPACING = 9;
/** Where the overhang under the deck edge meets the hull's own side. */
const KNUCKLE_Y = DECK_TOP_Y - 8;
const ABOVE_WATER_Y = 1.4;
const BELOW_WATER_Y = -0.5;
/** Shares of the beam at the knuckle. */
const WATERLINE_BEAM_SHARE = 0.96;
const BILGE_BEAM_SHARE = 0.5;

type Knot = readonly [x: number, value: number];

/** At the knuckle, stern to bow. */
const HALF_BEAM: readonly Knot[] = [
  [DECK_STERN_X, 13.5],
  [-136, HULL.halfBeam],
  [72, HULL.halfBeam],
  [128, 12.5],
  [158, 1.6],
  [DECK_BOW_X, 0.5],
];

const HULL_BOTTOM: readonly Knot[] = [
  [DECK_STERN_X, -HULL.draft],
  [142, -HULL.draft],
  [156, 1],
  [DECK_BOW_X, KNUCKLE_Y],
];

const PAINT = {
  deckEdge: 0x8a9198,
  overhang: 0x444b52,
  side: 0x5b646d,
  bootStripe: 0x191b1e,
  antifouling: 0x6e2a22,
};

/** One side of a cross-section: deck edge, down the side, in to the keel. */
type Rib = THREE.Vector3[];

/** The paint of the band below each point of a rib. */
const BAND_PAINT = [
  PAINT.deckEdge,
  PAINT.overhang,
  PAINT.side,
  PAINT.bootStripe,
  PAINT.antifouling,
  PAINT.antifouling,
];

/** The deck's outline is the top of every cross-section, so the sponsons follow the deck edge without being modeled separately. */
export function buildHullGeometry(): THREE.BufferGeometry {
  const stations = stationsAlongHull();
  const starboard = stations.map((x) => ribAt(x, starboardEdgeAt(x), 1));
  const port = stations.map((x) => ribAt(x, portEdgeAt(x), -1));

  const positions: number[] = [];
  const colors: number[] = [];
  const paint = new THREE.Color();
  const pushTriangle = (a: THREE.Vector3, b: THREE.Vector3, c: THREE.Vector3): void => {
    [a, b, c].forEach((corner) => {
      positions.push(corner.x, corner.y, corner.z);
      colors.push(paint.r, paint.g, paint.b);
    });
  };

  for (let station = 0; station + 1 < stations.length; station += 1) {
    BAND_PAINT.forEach((bandPaint, band) => {
      paint.set(bandPaint);
      const [upperAft, lowerAft] = [starboard[station][band], starboard[station][band + 1]];
      const [upperFore, lowerFore] = [starboard[station + 1][band], starboard[station + 1][band + 1]];
      pushTriangle(upperAft, lowerAft, lowerFore);
      pushTriangle(upperAft, lowerFore, upperFore);

      // the port side is the mirror image, so its faces wind the other way
      const [portUpperAft, portLowerAft] = [port[station][band], port[station][band + 1]];
      const [portUpperFore, portLowerFore] = [port[station + 1][band], port[station + 1][band + 1]];
      pushTriangle(portUpperAft, portLowerFore, portLowerAft);
      pushTriangle(portUpperAft, portUpperFore, portLowerFore);
    });
  }

  paint.set(PAINT.side);
  closeEnd(port[0], starboard[0], false, pushTriangle);
  closeEnd(port[port.length - 1], starboard[starboard.length - 1], true, pushTriangle);

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
  geometry.computeVertexNormals();
  return geometry;
}

function stationsAlongHull(): number[] {
  const corners = [
    ...new Set([...DECK_CORNERS_X, ...HALF_BEAM.map(([x]) => x), ...HULL_BOTTOM.map(([x]) => x)]),
  ].sort((a, b) => a - b);

  return corners.flatMap((from, index) => {
    const to = corners[index + 1];
    if (to === undefined) {
      return [from];
    }
    const pieces = Math.ceil((to - from) / WIDEST_STATION_SPACING);
    return Array.from({ length: pieces }, (_unused, piece) => from + ((to - from) * piece) / pieces);
  });
}

function ribAt(x: number, deckEdgeZ: number, side: 1 | -1): Rib {
  const halfBeam = valueAt(HALF_BEAM, x);
  const bottom = valueAt(HULL_BOTTOM, x);
  // forward of the stem's foot there is no hull this low: the points gather on its underside
  const notBelowBottom = (y: number): number => Math.max(y, Math.min(bottom, KNUCKLE_Y));
  const point = (beamShare: number, y: number): THREE.Vector3 =>
    new THREE.Vector3(x, notBelowBottom(y), side * halfBeam * beamShare);

  return [
    new THREE.Vector3(x, DECK_TOP_Y, deckEdgeZ),
    new THREE.Vector3(x, DECK_TOP_Y - DECK_THICKNESS, deckEdgeZ),
    point(1, KNUCKLE_Y),
    point(WATERLINE_BEAM_SHARE, ABOVE_WATER_Y),
    point(WATERLINE_BEAM_SHARE, BELOW_WATER_Y),
    point(BILGE_BEAM_SHARE, -HULL.draft),
    point(0, -HULL.draft),
  ];
}

function closeEnd(
  port: Rib,
  starboard: Rib,
  facesForward: boolean,
  pushTriangle: (a: THREE.Vector3, b: THREE.Vector3, c: THREE.Vector3) => void
): void {
  const outline = [...port, ...[...starboard].reverse()];
  const flat = outline.map((corner) => new THREE.Vector2(corner.z, corner.y));
  THREE.ShapeUtils.triangulateShape(flat, []).forEach(([a, b, c]) => {
    const [first, second, third] = [outline[a], outline[b], outline[c]];
    const normalX = (second.z - first.z) * (third.y - first.y) - (second.y - first.y) * (third.z - first.z);
    const windsForward = normalX < 0;
    if (windsForward === facesForward) {
      pushTriangle(first, second, third);
    } else {
      pushTriangle(first, third, second);
    }
  });
}

function valueAt(knots: readonly Knot[], x: number): number {
  const firstKnotAhead = knots.findIndex(([knotX]) => knotX >= x);
  const next = firstKnotAhead === -1 ? knots.length - 1 : Math.max(1, firstKnotAhead);
  const [fromX, from] = knots[next - 1];
  const [toX, to] = knots[next];
  return THREE.MathUtils.lerp(from, to, THREE.MathUtils.clamp((x - fromX) / (toX - fromX), 0, 1));
}

/**
 * Exactly as high as the collider under it. Its texture coordinates span the
 * deck's bounding rectangle, which is the rectangle the deck texture is painted on.
 */
export function buildDeckSurfaceGeometry(): THREE.BufferGeometry {
  const outline = [...PORT_EDGE, ...[...STARBOARD_EDGE].reverse()];
  const flat = outline.map(([x, z]) => new THREE.Vector2(x, z));
  const positions: number[] = [];
  const uvs: number[] = [];

  THREE.ShapeUtils.triangulateShape(flat, []).forEach(([a, b, c]) => {
    const [first, second, third] = [flat[a], flat[b], flat[c]];
    // seen from above with +z toward the viewer's feet, a face that winds this way looks up
    const facesUp =
      (second.x - first.x) * (third.y - first.y) - (second.y - first.y) * (third.x - first.x) < 0;
    (facesUp ? [first, second, third] : [first, third, second]).forEach(({ x, y: z }) => {
      positions.push(x, DECK_TOP_Y, z);
      // a canvas is uploaded top row last, so its top edge - the port side - is v = 1
      uvs.push((x - DECK_STERN_X) / DECK_LENGTH, 1 - (z - DECK_PORT_Z) / DECK_WIDTH);
    });
  });

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
  geometry.computeVertexNormals();
  return geometry;
}
