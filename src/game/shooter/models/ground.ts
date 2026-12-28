import * as THREE from "three";
import type { Random } from "@/game/shooter/seededRandom";

const VERTICES_PER_TRIANGLE = 3;

/**
 * A level square whose triangles each take their own shade between the two
 * given, so flat ground still reads as faceted. Level on purpose: the collider
 * under it is a plain box.
 */
export function facetedGround(
  halfExtentMetres: number,
  facetMetres: number,
  shades: readonly [number, number],
  random: Random
): THREE.BufferGeometry {
  const sideMetres = halfExtentMetres * 2;
  const facetsPerSide = Math.round(sideMetres / facetMetres);
  const grid = new THREE.PlaneGeometry(sideMetres, sideMetres, facetsPerSide, facetsPerSide);
  const ground = grid.toNonIndexed().rotateX(-Math.PI / 2);
  grid.dispose();

  const [darkest, lightest] = shades.map((shade) => new THREE.Color(shade));
  const triangleCount = ground.getAttribute("position").count / VERTICES_PER_TRIANGLE;
  const shade = new THREE.Color();
  const colours = Array.from({ length: triangleCount }, () => {
    shade.copy(darkest).lerp(lightest, random());
    return Array.from({ length: VERTICES_PER_TRIANGLE }, () => [shade.r, shade.g, shade.b]);
  }).flat(2);

  ground.setAttribute("color", new THREE.Float32BufferAttribute(colours, 3));
  return ground;
}
