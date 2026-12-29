const STORAGE_KEY = "logistics.progress.v1";
const STARS_TO_UNLOCK_NEXT = 1;

export interface ShiftRecord {
  bestScore: number;
  stars: number;
}

/** Best results per shift, kept in the browser. There is no server and nothing else is stored. */
export default class Progress {
  private readonly records: Record<number, ShiftRecord> = readStored();

  public recordOf(levelNumber: number): ShiftRecord | undefined {
    return this.records[levelNumber];
  }

  /** The first shift is always open; each later one needs a star on the shift before it. */
  public isUnlocked(levelNumber: number): boolean {
    const previous = this.records[levelNumber - 1];
    return levelNumber === 1 || (previous?.stars ?? 0) >= STARS_TO_UNLOCK_NEXT;
  }

  public keepBest(levelNumber: number, score: number, stars: number): void {
    const previous = this.records[levelNumber];
    this.records[levelNumber] = {
      bestScore: Math.max(score, previous?.bestScore ?? score),
      stars: Math.max(stars, previous?.stars ?? 0),
    };
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(this.records));
    } catch {
      // storage can be refused (private browsing, a full quota); the shift still counts for this visit
    }
  }
}

function readStored(): Record<number, ShiftRecord> {
  try {
    const stored: unknown = JSON.parse(window.localStorage.getItem(STORAGE_KEY) ?? "{}");
    return isRecords(stored) ? stored : {};
  } catch {
    return {};
  }
}

function isRecords(value: unknown): value is Record<number, ShiftRecord> {
  if (typeof value !== "object" || value === null) {
    return false;
  }
  return Object.values(value).every(
    (record) =>
      typeof record === "object" &&
      record !== null &&
      typeof (record as ShiftRecord).bestScore === "number" &&
      typeof (record as ShiftRecord).stars === "number"
  );
}
