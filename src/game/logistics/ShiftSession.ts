import * as THREE from "three";
import type EngineContext from "@/core/EngineContext";
import type GameObject from "@/core/GameObject";
import type InputSystem from "@/core/systems/InputSystem";
import TopDownRig from "@/core/systems/rigs/TopDownRig";
import type Holder from "@/game/logistics/model/Holder";
import type { RackKind } from "@/game/logistics/model/Holder";
import type { LevelDefinition, LocationId } from "@/game/logistics/model/LevelDefinition";
import type { OrderKind, OrderRow } from "@/game/logistics/model/OrderBook";
import ShiftModel, { CENTRAL_RETURN_RACK_ID } from "@/game/logistics/model/ShiftModel";
import type { ShiftEvent } from "@/game/logistics/model/ShiftModel";
import type { HandlingDirection, HandlingRequest } from "@/game/logistics/model/handling";
import { RULES } from "@/game/logistics/model/rules";
import { starsFor } from "@/game/logistics/model/scoring";
import type { ShiftReport } from "@/game/logistics/model/scoring";
import type { ArrowTarget } from "@/game/logistics/ui/LocationArrows";
import type LocationArrows from "@/game/logistics/ui/LocationArrows";
import type ShiftHud from "@/game/logistics/ui/ShiftHud";
import type { HintKey, HintNote, HintView, ScoreSoFar } from "@/game/logistics/ui/ShiftHud";
import { staffLook } from "@/game/logistics/models/staff";
import CartReadout from "./CartReadout";
import type { CartSlotReading } from "./CartReadout";
import CylinderField from "./CylinderField";
import type { SlotLocator } from "./CylinderField";
import DoorSigns, { signPlaceBeside } from "./DoorSigns";
import type { SignPlace } from "./DoorSigns";
import FloorClock from "./FloorClock";
import Floors from "./Floors";
import Furnishings from "./Furnishings";
import Grounds from "./Grounds";
import HandlingTimer from "./HandlingTimer";
import Hospital from "./Hospital";
import LocationSigns from "./LocationSigns";
import type { FloorCaption } from "./LocationSigns";
import Logist from "./Logist";
import Patients from "./Patients";
import Racks from "./Racks";
import ReachMarker from "./ReachMarker";
import ReaderLamps from "./ReaderLamps";
import SlidingDoors from "./SlidingDoors";
import StaffMember from "./StaffMember";
import SupplierTruck, { OVER_THE_PARKED_CAB } from "./SupplierTruck";
import { Actions, CAMERA, RACK_BASE_HEIGHT_METERS } from "./constants";
import { footprintOf, furnishingsFor } from "./furnishingPlan";
import {
  DOORS,
  FLOOR,
  ROOMS,
  Rect,
  RoomId,
  centerOf,
  distanceToRect,
  nearestPointOf,
  rackFootprint,
  rackSlotPoint,
  standingRoom,
} from "./layout";
import { NOTICE_KINDS_IN_ORDER } from "./notices";
import type { Notice } from "./notices";
import { staffOnShift } from "./staffRoster";
import { STRINGS, clockTime } from "./strings";

type Rack = Holder<RackKind>;

interface RackInReach {
  rack: Rack;
  footprint: Rect;
}

const STAFF_KEEP_FROM_WALLS_AND_FURNITURE_METERS = 0.3;
const RACK_CAPTION = { widthMeters: 2.4, southOfRackMeters: 0.6 };

const HANDLING_KEYS: ReadonlyArray<{ direction: HandlingDirection; action: string; key: string }> =
  [
    { direction: "put", action: Actions.put, key: "E" },
    { direction: "take", action: Actions.take, key: "Q" },
  ];
const ANY_OTHER_KEY_PREFIX = "Shift + ";
const SECONDS_ALLOWED: Partial<Record<OrderKind, number>> = {
  deliver: RULES.deliverDeadlineSeconds,
  call: RULES.callDeadlineSeconds,
};
/** An order turns red this long before its deadline. */
const URGENT_BELOW_SECONDS = 10;
const RAMP_SIGN: SignPlace = { id: "ramp", at: OVER_THE_PARKED_CAB, plate: "over" };

/** What on the floor the session speaks to after it has been built. */
interface OnTheFloor {
  logist: Logist;
  truck?: SupplierTruck;
  lamps: ReaderLamps;
  marker: ReachMarker;
  signs: DoorSigns;
  cartReadout: CartReadout;
  signPlaces: readonly SignPlace[];
}

/**
 * One shift being played: the accounting model, the entities that show it and
 * the glue that runs each frame between them, the keys and the HUD. Starting
 * the next shift means disposing of this and building another.
 */
export default class ShiftSession {
  private readonly handling = new HandlingTimer();
  private readonly locationOfRack = new Map<string, LocationId>();
  private readonly here = { x: 0, z: 0 };

  private constructor(
    private readonly model: ShiftModel,
    private readonly entities: readonly GameObject[],
    private readonly floor: OnTheFloor,
    private readonly rig: TopDownRig,
    private readonly clock: FloorClock,
    private readonly hud: ShiftHud,
    private readonly arrows: LocationArrows
  ) {
    model.locations.forEach((location) =>
      location.racks.forEach((rack) => this.locationOfRack.set(rack.id, location.id))
    );
  }

  public static async start(
    ctx: EngineContext,
    level: LevelDefinition,
    hud: ShiftHud,
    arrows: LocationArrows
  ): Promise<ShiftSession> {
    const model = new ShiftModel(level);
    const hasTruck = level.truckVisits.length > 0;
    const locationIds = model.locations.map((location) => location.id);
    const namedRooms: RoomId[] = hasTruck ? [...locationIds, "ramp"] : locationIds;
    const rackSpecs = model.locations.flatMap((location) =>
      location.racks.map(({ id, kind, slotCount }) => ({ id, kind, slotCount }))
    );

    const openRooms = new Set<RoomId>([...namedRooms, "corridor"]);
    const clock = new FloorClock();
    const logist = new Logist(ctx.physics, ctx.input);
    const furnishings = furnishingsFor(openRooms, ROOMS);
    const canStandAt = standingRoom(
      [
        ...furnishings.map(footprintOf),
        ...rackSpecs.map(({ id, slotCount }) => rackFootprint(id, slotCount)),
      ],
      STAFF_KEEP_FROM_WALLS_AND_FURNITURE_METERS
    );
    const staff = staffOnShift(openRooms).map(
      (posting, personNumber) =>
        new StaffMember(posting, staffLook(posting.role, personNumber), logist, canStandAt, clock)
    );
    const everyoneOnFoot = [logist, ...staff].map((person) => person.object3d);
    const truck = hasTruck ? new SupplierTruck(clock) : undefined;
    const lamps = new ReaderLamps(locationIds);
    const marker = new ReachMarker();
    const signPlaces = [...doorSignPlaces(locationIds), ...(hasTruck ? [RAMP_SIGN] : [])];
    const signs = new DoorSigns(signPlaces, clock);
    const cartReadout = new CartReadout(logist);
    const locate: SlotLocator = (holder, slotIndex, target) => {
      if (holder.kind === "cart") {
        return logist.cartSlotPosition(slotIndex, target);
      }
      if (holder.kind === "truckBed") {
        return truck ? truck.bedSlotPosition(slotIndex, target) : target;
      }
      const { x, z } = rackSlotPoint(holder.id, holder.slotCount, slotIndex);
      return target.set(x, RACK_BASE_HEIGHT_METERS, z);
    };

    // the logist goes in before the cylinders: entities update in spawn order,
    // and the cart's cylinders are drawn from where the cart has just turned to
    const entities: GameObject[] = [
      new Grounds(clock),
      new Hospital(ctx.physics, openRooms),
      new Floors(openRooms),
      new Racks(ctx.physics, rackSpecs),
      new Furnishings(ctx.physics, furnishings, clock),
      new Patients(
        model.locations.map(({ id, definition }) => ({ ward: id, patients: definition.patients })),
        level.number
      ),
      new LocationSigns(namedRooms, model.locations, centralRackCaptions(model)),
      marker,
      lamps,
      new SlidingDoors(openRooms, everyoneOnFoot, clock),
      logist,
      ...staff,
      ...(truck ? [truck] : []),
      new CylinderField(model, locate),
      signs,
      cartReadout,
    ];
    for (const entity of entities) {
      await ctx.world.spawn(entity);
    }

    const floorCenter = centerOf(FLOOR);
    const rig = new TopDownRig(logist.object3d, {
      tiltDegrees: CAMERA.tiltDegrees,
      distanceMeters: CAMERA.distanceMeters,
      followLagSeconds: CAMERA.followLagSeconds,
      overview: {
        center: new THREE.Vector3(floorCenter.x, 0, floorCenter.z),
        distanceMeters: CAMERA.overviewDistanceMeters,
      },
    });
    ctx.cameras.setRig(rig);

    const floor = { logist, truck, lamps, marker, signs, cartReadout, signPlaces };
    return new ShiftSession(model, entities, floor, rig, clock, hud, arrows);
  }

  public get isOver(): boolean {
    return this.model.isOver;
  }

  /** Holds still everything on the floor that moves by itself; the model is held by not being advanced. */
  public set isPaused(isPaused: boolean) {
    this.clock.isStopped = isPaused;
  }

  public get levelNumber(): number {
    return this.model.level.number;
  }

  public report(): ShiftReport {
    return this.model.report();
  }

  /**
   * The report counts every open call as unanswered, which is only true once
   * the shift is over: while it runs, a ringing call may yet be answered, so
   * its penalty is left out and the score does not fall at the bell.
   */
  private scoreSoFar(): ScoreSoFar {
    const report = this.model.report();
    const forCallsStillRinging =
      report.lines.find((line) => line.term === "callsUnanswered")?.points ?? 0;
    const total = report.total - forCallsStillRinging;
    return { total, ...starsFor(total, this.model.level) };
  }

  public update(deltaSeconds: number, ctx: EngineContext): void {
    this.model.advance(deltaSeconds);
    this.model.takeEvents().forEach((event) => this.react(event));

    const inReach = this.rackInReach();
    this.floor.marker.mark(inReach?.footprint);
    this.handleCylinders(deltaSeconds, ctx.input, inReach?.rack);
    this.floor.logist.showHandling(
      this.handling.progress,
      inReach && nearestPointOf(inReach.footprint, this.here)
    );
    this.rig.isShowingOverview = ctx.input.isDown(Actions.overview);

    this.hud.setTally(this.model.tally());
    this.hud.setClock(this.model.secondsLeft, this.model.secondsLeft / this.model.level.durationSeconds);
    this.hud.setScore(this.scoreSoFar());
    this.hud.setHint(this.hintFor(inReach?.rack, ctx.input), this.notes(ctx.input));
    const view = ctx.renderer.domElement;
    const notices = this.noticesByPlace();
    this.floor.cartReadout.show(
      this.cartSlots(),
      inReach && centerOf(inReach.footprint),
      !this.rig.isShowingOverview,
      view.clientHeight
    );
    const saidByBadges = this.arrows.update(
      ctx.cameras.camera,
      view.clientWidth,
      view.clientHeight,
      this.arrowTargets(notices),
      this.hud.panelRects()
    );
    this.floor.signs.show(notices, saidByBadges, view.clientHeight);
  }

  public dispose(ctx: EngineContext): void {
    ctx.cameras.setRig(undefined);
    this.entities.forEach((entity) => ctx.world.destroy(entity));
  }

  private react(event: ShiftEvent): void {
    switch (event.type) {
      case "truckArrived":
        this.floor.truck?.setAtRamp(true);
        this.hud.showBanner(STRINGS.banners.truckArrived);
        break;
      case "truckLeavingSoon":
        this.hud.showBanner(STRINGS.banners.truckLeavingSoon);
        break;
      case "truckLeft":
        this.floor.truck?.setAtRamp(false);
        this.hud.showBanner(STRINGS.banners.truckLeft);
        break;
      case "callOpened":
        this.floor.lamps.setCalling(event.locationId, true);
        this.hud.showBanner(STRINGS.banners.callOpened(STRINGS.roomNames[event.locationId]));
        break;
      case "callAnswered": {
        const room = STRINGS.roomNames[event.locationId];
        this.floor.lamps.setCalling(event.locationId, this.model.orders.hasOpenCall(event.locationId));
        this.hud.showBanner(
          event.onTime
            ? STRINGS.banners.callAnsweredOnTime(room)
            : STRINGS.banners.callAnsweredLate(room)
        );
        break;
      }
      case "read": {
        const locationId = this.locationOfRack.get(event.holderId);
        if (locationId) {
          this.floor.lamps.flash(locationId);
        }
        break;
      }
      case "stockFellBelowMinimum":
        // the sign by the door and the room's tiles already say so; a banner would nag
        break;
    }
  }

  private rackInReach(): RackInReach | undefined {
    this.here.x = this.floor.logist.object3d.position.x;
    this.here.z = this.floor.logist.object3d.position.z;

    let nearest: RackInReach | undefined;
    let nearestMeters: number = RULES.reachMeters;
    for (const rack of this.model.racks) {
      const footprint = this.footprintOf(rack);
      const meters = footprint ? distanceToRect(this.here, footprint) : Infinity;
      if (footprint && meters <= nearestMeters) {
        nearest = { rack, footprint };
        nearestMeters = meters;
      }
    }
    return nearest;
  }

  private footprintOf(rack: Rack): Rect | undefined {
    return rack.kind === "truckBed"
      ? this.floor.truck?.bedFootprint
      : rackFootprint(rack.id, rack.slotCount);
  }

  private handleCylinders(deltaSeconds: number, input: InputSystem, rack?: Rack): void {
    const asked = rack && this.askedHandling(input, rack.id);
    const isDoable =
      asked !== undefined &&
      this.floor.logist.isStanding &&
      this.model.planHandling(asked)?.obstacle === undefined;

    if (this.handling.advance(deltaSeconds, isDoable ? asked : undefined) && asked) {
      this.model.handle(asked);
    }
  }

  private askedHandling(input: InputSystem, rackId: string): HandlingRequest | undefined {
    const held = HANDLING_KEYS.find(({ action }) => input.isDown(action));
    return (
      held && {
        direction: held.direction,
        rackId,
        anyOtherCylinder: input.isDown(Actions.anyOtherCylinder),
      }
    );
  }

  private hintFor(rack: Rack | undefined, input: InputSystem): HintView | undefined {
    if (!rack) {
      return undefined;
    }
    const anyOtherCylinder = input.isDown(Actions.anyOtherCylinder);
    const keys = HANDLING_KEYS.map(({ direction, key }): HintKey => {
      const plan = this.model.planHandling({ direction, rackId: rack.id, anyOtherCylinder });
      const usual = plan ? STRINGS.hint.cylinder[plan.usualState] : "";
      const other = plan?.cylinder
        ? STRINGS.hint.cylinder[plan.cylinder.state]
        : STRINGS.hint.anyOther;
      return {
        key: anyOtherCylinder ? `${ANY_OTHER_KEY_PREFIX}${key}` : key,
        action: `${STRINGS.hint[direction]} ${anyOtherCylinder ? other : usual}`,
        obstacle: plan?.obstacle && STRINGS.hint.obstacles[direction][plan.obstacle],
      };
    });
    return { place: this.placeName(rack), keys, progress: this.handling.progress };
  }

  private notes(input: InputSystem): readonly HintNote[] {
    const isAskingToHandle = HANDLING_KEYS.some(({ action }) => input.isDown(action));
    return isAskingToHandle && !this.floor.logist.isStanding
      ? [{ text: STRINGS.hint.stopToHandle }]
      : [STRINGS.hint.anyOtherKey, STRINGS.hint.overview];
  }

  private placeName(rack: Rack): string {
    if (rack.kind === "truckBed") {
      return STRINGS.rackNames.truckBed;
    }
    const room = STRINGS.roomNames[this.locationOfRack.get(rack.id) ?? "central"];
    if (rack.kind === "centralFullRack" && this.locationOfRack.has(CENTRAL_RETURN_RACK_ID)) {
      return STRINGS.rackNames.inRoom(room, STRINGS.rackNames.fullRack);
    }
    return rack.kind === "centralReturnRack"
      ? STRINGS.rackNames.inRoom(room, STRINGS.rackNames.returnRack)
      : room;
  }

  private cartSlots(): Array<CartSlotReading | undefined> {
    const { cart } = this.model;
    return Array.from({ length: cart.slotCount }, (_unused, slot) => {
      const cylinder = cart.cylinderAt(slot);
      return (
        cylinder && {
          state: cylinder.state,
          pressureBar: cylinder.pressureBar,
          fillShare: Math.min(1, cylinder.pressureBar / RULES.newCylinderPressureBar),
        }
      );
    });
  }

  /** Every open order under the place it belongs to, and the truck under the ramp. */
  private noticesByPlace(): Map<string, Notice[]> {
    const byPlace = new Map<string, Notice[]>();
    this.model.openOrderRows().forEach((row) => {
      const notices = byPlace.get(row.locationId) ?? [];
      const sameKind = notices.find((notice) => notice.kind === row.kind);
      if (sameKind) {
        // rows come soonest first, so the time already shown is the most pressing one
        sameKind.quantity += row.quantity;
      } else {
        notices.push(orderNotice(row));
      }
      byPlace.set(row.locationId, notices);
    });
    byPlace.forEach((notices) => notices.sort(byKindOrder));

    const truck = this.truckNotice();
    if (truck) {
      byPlace.set(RAMP_SIGN.id, [truck]);
    }
    return byPlace;
  }

  private truckNotice(): Notice | undefined {
    const { truck, elapsedSeconds } = this.model;
    const leavesIn = truck.secondsUntilDeparture(elapsedSeconds);
    if (leavesIn !== undefined) {
      return {
        kind: "truckWaiting",
        quantity: 1,
        time: STRINGS.truck.leavesIn(clockTime(leavesIn)),
        isUrgent: leavesIn <= RULES.truckLeavingWarningSeconds,
      };
    }
    const arrivesIn = truck.secondsUntilArrival(elapsedSeconds);
    return arrivesIn === undefined
      ? undefined
      : {
          kind: "truckComing",
          quantity: 1,
          time: STRINGS.truck.arrivesIn(clockTime(arrivesIn)),
          isUrgent: false,
        };
  }

  /** A badge points at the place's sign where it has one, and at the middle of the room where it has not. */
  private arrowTargets(notices: ReadonlyMap<string, readonly Notice[]>): ArrowTarget[] {
    const signAt = new Map(this.floor.signPlaces.map((place) => [place.id, place.at]));
    const roomTarget = (room: RoomId, tone: ArrowTarget["tone"]): ArrowTarget => {
      const center = centerOf(ROOMS[room]);
      return {
        id: room,
        name: STRINGS.roomNames[room],
        at: signAt.get(room) ?? { x: center.x, y: 0, z: center.z },
        tone,
        notices: notices.get(room) ?? [],
      };
    };
    const locations = this.model.locations.map((location) =>
      roomTarget(
        location.id,
        this.model.orders.hasOpenCall(location.id)
          ? "calling"
          : location.shortfall > 0
            ? "short"
            : "calm"
      )
    );
    // the ramp is worth pointing at for as long as a truck is due or standing there
    return notices.has(RAMP_SIGN.id) ? [...locations, roomTarget("ramp", "calm")] : locations;
  }
}

/** The central store raises no orders of its own, so no sign hangs there. */
function doorSignPlaces(locationIds: readonly LocationId[]): SignPlace[] {
  return DOORS.filter(
    (door) => door.leadsTo !== "central" && locationIds.some((id) => id === door.leadsTo)
  ).map(signPlaceBeside);
}

function byKindOrder(a: Notice, b: Notice): number {
  return NOTICE_KINDS_IN_ORDER.indexOf(a.kind) - NOTICE_KINDS_IN_ORDER.indexOf(b.kind);
}

function orderNotice(row: OrderRow): Notice {
  const { secondsLeft } = row;
  return {
    kind: row.kind,
    quantity: row.quantity,
    time:
      secondsLeft === undefined
        ? ""
        : secondsLeft >= 0
          ? STRINGS.orders.secondsLeft(Math.ceil(secondsLeft))
          : STRINGS.orders.overdueBy(Math.ceil(-secondsLeft)),
    isUrgent: secondsLeft !== undefined && secondsLeft <= URGENT_BELOW_SECONDS,
    shareOfTimeLeft: shareOfTimeLeft(row),
  };
}

/** The central store has two racks side by side; a word in front of each says which is which. */
function centralRackCaptions(model: ShiftModel): FloorCaption[] {
  const racks = model.location("central")?.racks ?? [];
  return racks.map((rack) => {
    const footprint = rackFootprint(rack.id, rack.slotCount);
    return {
      text:
        rack.kind === "centralReturnRack"
          ? STRINGS.rackCaptions.returnRack
          : STRINGS.rackCaptions.fullRack,
      at: {
        x: centerOf(footprint).x,
        z: footprint.maxZ + RACK_CAPTION.southOfRackMeters,
      },
      widthMeters: RACK_CAPTION.widthMeters,
    };
  });
}

function shareOfTimeLeft(row: OrderRow): number | undefined {
  const allowedSeconds = SECONDS_ALLOWED[row.kind];
  return row.secondsLeft === undefined || allowedSeconds === undefined
    ? undefined
    : THREE.MathUtils.clamp(row.secondsLeft / allowedSeconds, 0, 1);
}
