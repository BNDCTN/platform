import type {
  LevelDefinition,
  LocationDefinition,
  LocationId,
  LocationKind,
  StockNorm,
} from "./LevelDefinition";

interface LocationTraits {
  kind: LocationKind;
  consumptionPosts: number;
  beds: number;
  norm: StockNorm;
}

/** What stays true of a location on every shift; a level adds its rack and starting stock. */
const TRAITS: Record<LocationId, LocationTraits> = {
  central: { kind: "centralStore", consumptionPosts: 0, beds: 0, norm: { min: 0, max: 16 } },
  terapia: { kind: "ward", consumptionPosts: 1, beds: 4, norm: { min: 1, max: 3 } },
  khirurhiia: { kind: "ward", consumptionPosts: 1, beds: 7, norm: { min: 1, max: 3 } },
  kardiolohiia: { kind: "ward", consumptionPosts: 1, beds: 4, norm: { min: 1, max: 3 } },
  reanimatsiia: { kind: "ward", consumptionPosts: 2, beds: 7, norm: { min: 2, max: 4 } },
  skhid: { kind: "departmentStore", consumptionPosts: 0, beds: 0, norm: { min: 1, max: 4 } },
};

const CENTRAL_RACK_SLOTS = 16;
const CENTRAL_RETURN_RACK_SLOTS = 12;

interface ShiftStart {
  rackSlots: number;
  fullCylinders: number;
  openedCylindersBar?: readonly number[];
  /** Left out for a store. */
  patients?: number;
}

function stocked(id: LocationId, start: ShiftStart): LocationDefinition {
  return {
    id,
    ...TRAITS[id],
    patients: start.patients ?? 0,
    rackSlots: start.rackSlots,
    startingFullCylinders: start.fullCylinders,
    startingOpenedCylindersBar: start.openedCylindersBar ?? [],
  };
}

function centralStore(fullCylinders: number, hasReturnRack: boolean): LocationDefinition {
  return {
    ...stocked("central", { rackSlots: CENTRAL_RACK_SLOTS, fullCylinders }),
    returnRackSlots: hasReturnRack ? CENTRAL_RETURN_RACK_SLOTS : undefined,
  };
}

/**
 * The shifts get busier: some wards part empty on the first two, every bed
 * taken on the third. A ward that draws less also starts with less in its opened
 * cylinders, so the first shortages still come within the first minute and a half.
 *
 * Star thresholds sit between two simulated players: one who does nothing
 * (182, 321 and 310 points) and one who never hesitates (720, 1428 and 2295).
 */
export const LEVELS: readonly LevelDefinition[] = [
  {
    number: 1,
    durationSeconds: 240,
    collectsEmpties: false,
    locations: [
      centralStore(10, false),
      stocked("terapia", { patients: 3, rackSlots: 6, fullCylinders: 1, openedCylindersBar: [100] }),
      stocked("khirurhiia", { patients: 6, rackSlots: 6, fullCylinders: 2, openedCylindersBar: [50] }),
      stocked("reanimatsiia", { patients: 4, rackSlots: 10, fullCylinders: 2, openedCylindersBar: [90, 50] }),
    ],
    truckVisits: [],
    calls: [],
    starThresholds: [430, 580, 680],
  },
  {
    number: 2,
    durationSeconds: 300,
    collectsEmpties: true,
    locations: [
      centralStore(5, true),
      stocked("terapia", { patients: 4, rackSlots: 4, fullCylinders: 1, openedCylindersBar: [120] }),
      stocked("khirurhiia", { patients: 4, rackSlots: 4, fullCylinders: 2, openedCylindersBar: [30] }),
      stocked("kardiolohiia", { patients: 3, rackSlots: 4, fullCylinders: 1, openedCylindersBar: [130] }),
      stocked("reanimatsiia", { patients: 6, rackSlots: 7, fullCylinders: 3, openedCylindersBar: [130, 70] }),
    ],
    truckVisits: [{ arrivesAtSeconds: 75, departsAtSeconds: 255, fullCylinders: 10 }],
    calls: [],
    starThresholds: [950, 1230, 1350],
  },
  {
    number: 3,
    durationSeconds: 300,
    collectsEmpties: true,
    locations: [
      centralStore(8, true),
      stocked("terapia", { patients: 4, rackSlots: 4, fullCylinders: 2, openedCylindersBar: [100] }),
      stocked("khirurhiia", { patients: 7, rackSlots: 4, fullCylinders: 2, openedCylindersBar: [40] }),
      stocked("kardiolohiia", { patients: 4, rackSlots: 4, fullCylinders: 1, openedCylindersBar: [160] }),
      stocked("reanimatsiia", { patients: 7, rackSlots: 7, fullCylinders: 3, openedCylindersBar: [140, 70] }),
      stocked("skhid", { rackSlots: 4, fullCylinders: 3 }),
    ],
    truckVisits: [
      { arrivesAtSeconds: 20, departsAtSeconds: 90, fullCylinders: 10 },
      { arrivesAtSeconds: 210, departsAtSeconds: 285, fullCylinders: 0 },
    ],
    calls: [
      { atSeconds: 50, locationId: "kardiolohiia" },
      { atSeconds: 105, locationId: "khirurhiia" },
      { atSeconds: 150, locationId: "reanimatsiia" },
      { atSeconds: 200, locationId: "terapia" },
      { atSeconds: 205, locationId: "reanimatsiia" },
      { atSeconds: 260, locationId: "kardiolohiia" },
    ],
    starThresholds: [1400, 1900, 2250],
  },
];
