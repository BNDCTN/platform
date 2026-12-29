export type LocationId =
  | "central"
  | "terapia"
  | "khirurhiia"
  | "kardiolohiia"
  | "reanimatsiia"
  | "skhid";

export type LocationKind = "centralStore" | "ward" | "departmentStore";

export interface StockNorm {
  min: number;
  max: number;
}

export interface LocationDefinition {
  id: LocationId;
  kind: LocationKind;
  /** How many cylinders the location draws from at once; stores draw from none. */
  consumptionPosts: number;
  /** A store has no beds. */
  beds: number;
  /** How many of the beds are taken this shift: what the posts draw is in proportion. */
  patients: number;
  norm: StockNorm;
  rackSlots: number;
  /** The central store's second rack, where empties wait for the truck. */
  returnRackSlots?: number;
  startingFullCylinders: number;
  startingOpenedCylindersBar: readonly number[];
}

export interface TruckVisit {
  arrivesAtSeconds: number;
  departsAtSeconds: number;
  fullCylinders: number;
}

export interface ScheduledCall {
  atSeconds: number;
  locationId: LocationId;
}

export interface LevelDefinition {
  number: number;
  durationSeconds: number;
  locations: readonly LocationDefinition[];
  truckVisits: readonly TruckVisit[];
  calls: readonly ScheduledCall[];
  /** Whether spent cylinders raise collect orders and score when sent back. */
  collectsEmpties: boolean;
  /** Points for one, two and three stars. */
  starThresholds: readonly [number, number, number];
}
