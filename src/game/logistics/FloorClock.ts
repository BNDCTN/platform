/**
 * Shared by everything on the floor that moves by itself. The engine has no
 * pause and keeps updating entities under the pause screen, so each of them
 * asks this before it moves.
 */
export default class FloorClock {
  public isStopped = false;
}
