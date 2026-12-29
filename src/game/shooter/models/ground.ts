import * as THREE from "three";
import type { Random } from "@/core/seededRandom";

const VERTICES_PER_TRIANGLE = 3;

/**
 * A level square whose triangles each take their own shade between the two
 * given, so flat ground still reads as faceted. Level on purpose: the collider
 * under it is a plain box.
 */
export function facetedGround(
  halfExtentMeters: number,
  facetMeters: number,
  shades: readonly [number, number],
  random: Random
): THREE.BufferGeometry {
  const sideMeters = halfExtentMeters * 2;
  const facetsPerSide = Math.round(sideMeters / facetMeters);
  const grid = new THREE.PlaneGeometry(sideMeters, sideMeters, facetsPerSide, facetsPerSide);
  const ground = grid.toNonIndexed().rotateX(-Math.PI / 2);
  grid.dispose();

  const [darkest, lightest] = shades.map((shade) => new THREE.Color(shade));
  const triangleCount = ground.getAttribute("position").count / VERTICES_PER_TRIANGLE;
  const shade = new THREE.Color();
  const colors = Array.from({ length: triangleCount }, () => {
    shade.copy(darkest).lerp(lightest, random());
    return Array.from({ length: VERTICES_PER_TRIANGLE }, () => [shade.r, shade.g, shade.b]);
  }).flat(2);

  ground.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
  return ground;
}
