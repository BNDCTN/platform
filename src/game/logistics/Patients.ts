import { Random, seededRandom } from "@/core/seededRandom";
import { PATIENT_LOOKS } from "@/game/logistics/models/patient";
import InstancedScenery from "./InstancedScenery";
import { PropPlacement, bedsOf } from "./furnishingPlan";
import type { RoomId } from "./layout";

export interface WardOccupancy {
  ward: RoomId;
  patients: number;
}

/** Multiplied by the shift's number: each shift fills different beds, the same on every load. */
const BED_LOTTERY_SEED = 97;

/**
 * As many people resting in each ward as the accounting says draw oxygen
 * there. Nothing on the floor ever changes them: running short costs points,
 * never a patient.
 */
export default class Patients extends InstancedScenery {
  constructor(
    private readonly wards: readonly WardOccupancy[],
    private readonly shiftNumber: number
  ) {
    super();
  }

  public init(): void {
    const random = seededRandom(BED_LOTTERY_SEED * this.shiftNumber);
    const takenBeds = this.wards.flatMap(({ ward, patients }) =>
      shuffled(bedsOf(ward), random).slice(0, patients)
    );
    const firstLook = Math.floor(random() * PATIENT_LOOKS.length);
    const bedsByLook = PATIENT_LOOKS.map((_look, look) =>
      takenBeds.filter((_bed, bed) => (firstLook + bed) % PATIENT_LOOKS.length === look)
    );
    this.object3d.add(
      ...PATIENT_LOOKS.flatMap((look, index) =>
        bedsByLook[index].length === 0 ? [] : this.copiesOf(look, bedsByLook[index], false)
      )
    );
  }
}

/** Fisher-Yates on a copy. */
function shuffled(beds: readonly PropPlacement[], random: Random): PropPlacement[] {
  const order = [...beds];
  for (let last = order.length - 1; last > 0; last -= 1) {
    const other = Math.floor(random() * (last + 1));
    [order[last], order[other]] = [order[other], order[last]];
  }
  return order;
}
