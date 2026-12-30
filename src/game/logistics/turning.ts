import * as THREE from "three";

export function turnedToward(
  headingRadians: number,
  wantedRadians: number,
  largestStepRadians: number
): number {
  const shortestTurn = Math.atan2(
    Math.sin(wantedRadians - headingRadians),
    Math.cos(wantedRadians - headingRadians)
  );
  return (
    headingRadians + THREE.MathUtils.clamp(shortestTurn, -largestStepRadians, largestStepRadians)
  );
}
