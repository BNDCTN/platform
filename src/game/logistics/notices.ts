import type { OrderKind } from "@/game/logistics/model/OrderBook";
import type { IconName } from "@/game/logistics/ui/icons";

export type NoticeKind = OrderKind | "truckComing" | "truckWaiting";

/**
 * One thing a place wants, as the sign by its door and its badge on the edge
 * of the screen both show it.
 */
export interface Notice {
  kind: NoticeKind;
  /** Cylinders wanted, or calls open. */
  quantity: number;
  /** The time left or run over, ready to read; empty for what has no deadline. */
  time: string;
  isUrgent: boolean;
  /** 1 down to 0 through the time allowed; absent for what has no deadline. */
  shareOfTimeLeft?: number;
}

/** Left to right on a sign: what is timed against the player comes first. */
export const NOTICE_KINDS_IN_ORDER: readonly NoticeKind[] = [
  "call",
  "deliver",
  "collect",
  "truckWaiting",
  "truckComing",
];

export const NOTICE_ICONS: Record<NoticeKind, IconName> = {
  call: "bell",
  deliver: "deliver",
  collect: "collect",
  truckComing: "truck",
  truckWaiting: "truck",
};

/** Everything a notice shows, as text: two that read the same need no redrawing. */
export function readingOf(notices: readonly Notice[]): string {
  return notices
    .map(({ kind, quantity, time, isUrgent }) => `${kind}|${quantity}|${time}|${isUrgent}`)
    .join(";");
}
