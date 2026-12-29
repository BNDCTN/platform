import type { HandlingRequest } from "@/game/logistics/model/handling";
import { RULES } from "@/game/logistics/model/rules";

/**
 * Moving one cylinder takes time, and holding the key keeps moving them. A key
 * repeat raises no press edge in the input system, so the repeat is counted
 * here from the key simply being down.
 */
export default class HandlingTimer {
  private current?: HandlingRequest;
  private elapsedSeconds = 0;

  /** 0 to 1 through the cylinder being handled. */
  public get progress(): number {
    return this.elapsedSeconds / RULES.handlingSecondsPerCylinder;
  }

  /**
   * Call every frame with what the player is asking for, or nothing. Returns
   * true on the frame a cylinder's worth of handling completes. Letting go,
   * or asking for something else, starts over.
   */
  public advance(deltaSeconds: number, request: HandlingRequest | undefined): boolean {
    if (!request || !isSameRequest(request, this.current)) {
      this.current = request;
      this.elapsedSeconds = 0;
      return false;
    }
    this.elapsedSeconds += deltaSeconds;
    if (this.elapsedSeconds < RULES.handlingSecondsPerCylinder) {
      return false;
    }
    this.elapsedSeconds -= RULES.handlingSecondsPerCylinder;
    return true;
  }
}

function isSameRequest(a: HandlingRequest, b: HandlingRequest | undefined): boolean {
  return (
    b !== undefined &&
    a.direction === b.direction &&
    a.rackId === b.rackId &&
    a.anyOtherCylinder === b.anyOtherCylinder
  );
}
