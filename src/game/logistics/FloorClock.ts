/**
 * The engine has no pause and keeps updating entities under the pause screen, so whatever moves
 * by itself asks this first.
 */
export default class FloorClock {
  public isStopped = false;
}
