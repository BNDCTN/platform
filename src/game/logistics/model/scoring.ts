import type { LevelDefinition } from "./LevelDefinition";
import type { OrderKind } from "./OrderBook";

export type ScoreTerm =
  | "secondsInNorm"
  | "lateDeliveries"
  | "surplusFull"
  | "shippedEmpties"
  | "returnedEmpties"
  | "gasLostBar"
  | "callsOnTime"
  | "callsLate"
  | "callsUnanswered";

export type ShiftCounts = Record<ScoreTerm, number>;

export const POINTS_PER: Record<ScoreTerm, number> = {
  secondsInNorm: 1,
  lateDeliveries: -30,
  surplusFull: -20,
  shippedEmpties: 30,
  returnedEmpties: 10,
  /** A full cylinder sent back to the supplier carries 190 bar above empty: 57 points. */
  gasLostBar: -0.3,
  callsOnTime: 100,
  callsLate: 30,
  callsUnanswered: -50,
};

const ALWAYS_SCORED: readonly ScoreTerm[] = ["secondsInNorm", "lateDeliveries", "surplusFull"];
const SCORED_WITH_RETURNS: readonly ScoreTerm[] = [
  "shippedEmpties",
  "returnedEmpties",
  "gasLostBar",
];
const SCORED_WITH_CALLS: readonly ScoreTerm[] = ["callsOnTime", "callsLate", "callsUnanswered"];

export interface ScoreLine {
  term: ScoreTerm;
  count: number;
  points: number;
}

export interface ShiftReport {
  lines: ScoreLine[];
  total: number;
  stars: number;
  /** Absent once all three stars are earned. */
  pointsToNextStar?: number;
  meanSecondsToClose: Partial<Record<OrderKind, number>>;
}

/** A term joins the sum together with its mechanic, so a level never scores what it has not taught. */
export function scoreShift(
  counts: ShiftCounts,
  level: LevelDefinition,
  meanSecondsToClose: Partial<Record<OrderKind, number>>
): ShiftReport {
  const terms = [
    ...ALWAYS_SCORED,
    ...(level.collectsEmpties ? SCORED_WITH_RETURNS : []),
    ...(level.calls.length > 0 ? SCORED_WITH_CALLS : []),
  ];
  const lines = terms.map((term) => {
    const count = Math.round(counts[term]);
    return { term, count, points: Math.round(count * POINTS_PER[term]) };
  });
  const total = lines.reduce((sum, line) => sum + line.points, 0);

  return { lines, total, ...starsFor(total, level), meanSecondsToClose };
}

export function starsFor(
  total: number,
  level: LevelDefinition
): Pick<ShiftReport, "stars" | "pointsToNextStar"> {
  const stars = level.starThresholds.filter((threshold) => total >= threshold).length;
  const nextThreshold = level.starThresholds[stars];
  return {
    stars,
    pointsToNextStar: nextThreshold === undefined ? undefined : nextThreshold - total,
  };
}
