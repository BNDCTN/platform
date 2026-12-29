import type { RoomId } from "./layout";
import type { CylinderState } from "@/game/logistics/model/Cylinder";
import type { HandlingObstacle } from "@/game/logistics/model/handling";
import type { OrderKind } from "@/game/logistics/model/OrderBook";
import type { ScoreTerm } from "@/game/logistics/model/scoring";

/** Every word the player reads, in one place, so another language is one more file like this. */
export const STRINGS = {
  title: "In the Green",
  subtitle: "A logistician's shift: cylinders go where they are needed, and the floor keeps the books",

  roomNames: {
    central: "Central Store",
    terapia: "General Ward",
    khirurhiia: "Surgery",
    kardiolohiia: "Cardiology",
    reanimatsiia: "Intensive Care",
    skhid: "East Store",
    ramp: "Ramp",
    corridor: "Corridor",
  } satisfies Record<RoomId, string>,

  /** Painted on the floor in front of the central store's two racks. */
  rackCaptions: {
    fullRack: "full",
    returnRack: "returns",
  },

  rackNames: {
    returnRack: "return rack",
    fullRack: "full rack",
    truckBed: "Truck bed",
    inRoom: (room: string, rack: string) => `${room}, ${rack}`,
  },

  levels: [
    { name: "First Shift", teaches: "deliveries only" },
    { name: "Return Run", teaches: "empties and the supplier's truck" },
    { name: "Call Button", teaches: "urgent calls and the ward store" },
  ],

  tiles: {
    total: "total",
    full: "full",
    inUse: "in use",
    empty: "empty",
  },

  clock: {
    untilShiftEnds: "left in the shift",
  },

  /** On the sign over the truck's place at the ramp. */
  truck: {
    arrivesIn: (time: string) => `due in ${time}`,
    leavesIn: (time: string) => `leaves in ${time}`,
  },

  score: {
    toNextStar: (points: number) => `${points} to next star`,
    allStars: "all three stars",
  },

  orders: {
    kinds: {
      call: "Call",
      deliver: "Deliver",
      collect: "Collect",
    } satisfies Record<OrderKind, string>,
    overdueBy: (seconds: number) => `+${seconds}s`,
    secondsLeft: (seconds: number) => `${seconds}s`,
    quantity: (count: number) => `x${count}`,
  },

  hint: {
    put: "put",
    take: "take",
    cylinder: {
      full: "a full one",
      inUse: "one in use",
      empty: "an empty one",
    } satisfies Record<CylinderState, string>,
    anyOther: "another",
    obstacles: {
      put: { nothingToMove: "none on the cart", noFreeSlot: "no free slot" },
      take: { nothingToMove: "none here", noFreeSlot: "the cart is full" },
    } satisfies Record<"put" | "take", Record<HandlingObstacle, string>>,
    stopToHandle: "Stand still to handle cylinders",
    anyOtherKey: { key: "Shift", text: "any other cylinder" },
    overview: { key: "M", text: "floor overview" },
  },

  banners: {
    truckArrived: "The truck is at the ramp",
    truckLeavingSoon: "The truck leaves in 30 s",
    truckLeft: "The truck has left",
    callOpened: (room: string) => `Call from ${room}`,
    callAnsweredOnTime: (room: string) => `${room}: call answered in time`,
    callAnsweredLate: (room: string) => `${room}: call answered late`,
    shiftStarted: (level: number, name: string) => `Shift ${level}: ${name}`,
  },

  menu: {
    chooseShift: "Choose a shift",
    start: "Start",
    howToChoose: [
      ["Arrows", "move"],
      ["Enter", "confirm"],
      ["Mouse", "click"],
    ],
    shift: (level: number) => `Shift ${level}`,
    best: (points: number) => `Best ${points}`,
    notPlayed: "Not played yet",
    locked: (previousLevel: number) => `Opens with one star in shift ${previousLevel}`,
    loading: "Setting up the shift",
    controlsHeading: "Controls",
    controls: [
      ["W A S D", "walk with the cart (arrows work too)"],
      ["E", "put a cylinder from the cart on a rack or the truck"],
      ["Q", "take a cylinder onto the cart"],
      ["Shift + E / Q", "move any other cylinder, lowest pressure first"],
      ["M", "hold for an overview of the floor"],
      ["Esc", "pause"],
    ],
    paused: "Paused",
    resume: "Resume",
    restart: "Restart the shift",
    leave: "Back to shifts",
    nextShift: "Next shift",
    again: "Play again",
  },

  report: {
    heading: (level: number) => `Shift ${level} report`,
    total: "Total",
    terms: {
      secondsInNorm: "Seconds with stock in range",
      lateDeliveries: "Deliveries that took over 45 s",
      surplusFull: "Full cylinders above the maximum",
      shippedEmpties: "Empties that left with the truck",
      returnedEmpties: "Empties on the return rack",
      gasLostBar: "Gas sent back to the supplier, bar",
      callsOnTime: "Calls answered within 40 s",
      callsLate: "Calls answered later",
      callsUnanswered: "Calls left unanswered",
    } satisfies Record<ScoreTerm, string>,
    toNextStar: (points: number) => `${points} more for the next star`,
    allStars: "All three stars are yours",
    noStar: "One star opens the next shift",
    meanHeading: "Average time to finish",
    meanSeconds: (seconds: number) => `${seconds} s`,
    meanNone: "none",
  },
};

export function clockTime(seconds: number): string {
  const whole = Math.max(0, Math.ceil(seconds));
  return `${Math.floor(whole / 60)}:${String(whole % 60).padStart(2, "0")}`;
}
