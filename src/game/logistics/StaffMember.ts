import * as THREE from "three";
import LowPolyObject from "@/core/lowpoly/LowPolyObject";
import { FigureLook, Footprint, figureParts } from "@/game/logistics/models/figure";
import { CART_FOOTPRINT } from "@/game/logistics/models/logist";
import {
  PUSHED_THINGS,
  PUSHING_FOOTPRINT,
  WALKING_FOOTPRINT,
} from "@/game/logistics/models/staff";
import Figure from "./Figure";
import type FloorClock from "./FloorClock";
import type { FloorPoint } from "./layout";
import type { StaffPosting, Waypoint } from "./staffRoster";
import { turnedToward } from "./turning";

export interface PassingCart {
  readonly object3d: THREE.Object3D;
  readonly floorVelocity: Readonly<THREE.Vector3>;
  /** Which way its front points, as a turn about the vertical from south. */
  readonly headingRadians: number;
}

export type StandingRoom = (point: FloorPoint) => boolean;

const ARRIVED_WITHIN_METERS = 0.05;
const ACCELERATION_MPS2 = 3;
const TURN_RATE_RADIANS_PER_SECOND = Math.PI * 1.5;
/** Pressed against a wall the cart still reads a third of a meter a second. */
const CART_PARKED_BELOW_MPS = 0.4;
/** A step across the cart's whole path takes most of a second, so room is made this early. */
const LOOKS_AHEAD_SECONDS = 1;
const ELBOW_ROOM_METERS = 0.2;
/** With no elbow room they pass this close sooner than cross in front of the cart. */
const SQUEEZE_ROOM_METERS = 0.05;
const STEP_ASIDE_MPS = 2.2;
const SETTLED_WITHIN_METERS = 0.08;
/** Dead ahead of the cart there is no nearer side; the one already chosen is kept. */
const KEEPS_ITS_SIDE_WITHIN_METERS = 0.15;
/** The share of each meter walked that goes toward the cart's path; less is walking alongside. */
const NEARS_PATH_ABOVE = 0.3;
const WAY_ASIDE_CHECKED_EVERY_METERS = 0.4;
const NOTICES_CART_WITHIN_METERS = 4.5;
/** Further round than this the cart is behind them, and nobody cranes to see it. */
const LOOKS_ROUND_UP_TO_RADIANS = THREE.MathUtils.degToRad(100);
const OUT_OF_STEP_PER_METER_EAST = 0.37;
const OUT_OF_STEP_PER_METER_SOUTH = 0.61;

/**
 * Someone else at work on the floor. They have no body, so they can never
 * block a door or cost the player a second: they stand clear of where the
 * cart is going, walk round it when it is parked, and then go back to their
 * round.
 */
export default class StaffMember extends LowPolyObject {
  private figure?: Figure;

  /** Where the round has got to, before any step aside is added. */
  private readonly onRoute: FloorPoint;
  private readonly heading: FloorPoint = { x: 0, z: 1 };
  /** Off the round, to stand clear of the cart. */
  private readonly aside: FloorPoint = { x: 0, z: 0 };
  private readonly wantedAside: FloorPoint = { x: 0, z: 0 };
  /** The way the cart is coming by; when it is parked, the way this walker is coming up to it. */
  private readonly sweep: FloorPoint = { x: 0, z: 1 };
  private readonly probe: FloorPoint = { x: 0, z: 0 };
  /** The middle of this footprint from the cart along and across its sweep, and the room needed. */
  private readonly passing = {
    aheadMeters: 0,
    besideMeters: 0,
    roomAcrossMeters: 0,
    roomAlongMeters: 0,
  };
  private readonly footprint: Footprint;
  private keptSide = 1;
  private nextWaypointIndex: number;
  private pauseSecondsLeft: number;
  private standsFacingDegrees?: number;
  private speedMps = 0;
  private facingRadians = 0;

  constructor(
    private readonly posting: StaffPosting,
    private readonly look: FigureLook,
    private readonly givesWayTo: PassingCart,
    private readonly canStandAt: StandingRoom,
    private readonly clock: FloorClock
  ) {
    super();
    this.footprint = posting.pushes ? PUSHING_FOOTPRINT : WALKING_FOOTPRINT;
    const [start] = posting.route;
    this.onRoute = { x: start.x, z: start.z };
    this.nextWaypointIndex = 1 % posting.route.length;
    this.pauseSecondsLeft = start.pauseSeconds ?? 0;
    this.standsFacingDegrees = start.facingDegrees;
    this.facingRadians = THREE.MathUtils.degToRad(start.facingDegrees ?? 0);
  }

  public init(): void {
    const { pushes } = this.posting;
    const [start] = this.posting.route;
    this.figure = new Figure(
      figureParts(this.look),
      (parts, castsShadows) => this.assemble(parts, { castsShadows }).root,
      pushes ? "onHandle" : "hanging",
      // no two rounds start on the same spot, so no two figures breathe and glance in step
      (start.x * OUT_OF_STEP_PER_METER_EAST + start.z * OUT_OF_STEP_PER_METER_SOUTH) % 1
    );
    this.object3d.add(this.figure.root);
    if (pushes) {
      this.object3d.add(this.assemble(PUSHED_THINGS[pushes]).root);
    }
    this.object3d.position.set(this.onRoute.x, 0, this.onRoute.z);
    this.object3d.rotation.y = this.facingRadians;
  }

  public update(deltaSeconds: number): void {
    if (this.clock.isStopped || deltaSeconds <= 0) {
      return;
    }
    const position = this.object3d.position;
    const cameFromX = position.x;
    const cameFromZ = position.z;

    this.headForNextWaypoint(deltaSeconds);
    const mayWalkOn = this.makeWayForCart();
    this.walkTheRound(deltaSeconds, mayWalkOn);
    this.stepAside(deltaSeconds);
    position.set(this.onRoute.x + this.aside.x, 0, this.onRoute.z + this.aside.z);

    this.turnToFace(deltaSeconds);
    const coveredMeters = Math.hypot(position.x - cameFromX, position.z - cameFromZ);
    this.animateFigure(deltaSeconds, coveredMeters / deltaSeconds);
  }

  private animateFigure(deltaSeconds: number, speedMps: number): void {
    if (!this.figure) {
      return;
    }
    const hasSteppedAway = Math.hypot(this.aside.x, this.aside.z) > SETTLED_WITHIN_METERS;
    this.figure.isBusyWithHands = this.isStandingToFace && !hasSteppedAway;
    this.figure.lookToward = this.turnOfHeadToCart();
    this.figure.animate(deltaSeconds, speedMps);
  }

  /** How far the head has to turn to watch the cart go by; nothing when it is far off or behind. */
  private turnOfHeadToCart(): number | undefined {
    const cart = this.givesWayTo.object3d.position;
    const toCartX = cart.x - this.object3d.position.x;
    const toCartZ = cart.z - this.object3d.position.z;
    if (Math.hypot(toCartX, toCartZ) > NOTICES_CART_WITHIN_METERS) {
      return undefined;
    }
    const turn = turnedToward(0, Math.atan2(toCartX, toCartZ) - this.facingRadians, Math.PI);
    return Math.abs(turn) < LOOKS_ROUND_UP_TO_RADIANS ? turn : undefined;
  }

  /** Stopped at a waypoint that says what to face: a bed, a desk, a shelf. */
  private get isStandingToFace(): boolean {
    return this.pauseSecondsLeft > 0 && this.standsFacingDegrees !== undefined;
  }

  private get isGoingSomewhere(): boolean {
    return this.pauseSecondsLeft <= 0 && this.posting.route.length > 1;
  }

  private headForNextWaypoint(deltaSeconds: number): void {
    this.pauseSecondsLeft = Math.max(0, this.pauseSecondsLeft - deltaSeconds);
    const next = this.posting.route[this.nextWaypointIndex];
    const leftMeters = Math.hypot(next.x - this.onRoute.x, next.z - this.onRoute.z);
    if (this.isGoingSomewhere && leftMeters > ARRIVED_WITHIN_METERS) {
      this.heading.x = (next.x - this.onRoute.x) / leftMeters;
      this.heading.z = (next.z - this.onRoute.z) / leftMeters;
    }
  }

  private walkTheRound(deltaSeconds: number, mayWalkOn: boolean): void {
    const next = this.posting.route[this.nextWaypointIndex];
    const leftMeters = Math.hypot(next.x - this.onRoute.x, next.z - this.onRoute.z);
    const wantedMps = this.isGoingSomewhere && mayWalkOn ? this.posting.walkingSpeedMps : 0;
    this.speedMps = approach(this.speedMps, wantedMps, ACCELERATION_MPS2 * deltaSeconds);

    const stepMeters = Math.min(this.speedMps * deltaSeconds, leftMeters);
    this.onRoute.x += this.heading.x * stepMeters;
    this.onRoute.z += this.heading.z * stepMeters;
    if (this.isGoingSomewhere && leftMeters - stepMeters <= ARRIVED_WITHIN_METERS) {
      this.arriveAt(next);
    }
  }

  private arriveAt(waypoint: Waypoint): void {
    this.onRoute.x = waypoint.x;
    this.onRoute.z = waypoint.z;
    this.pauseSecondsLeft = waypoint.pauseSeconds ?? 0;
    this.standsFacingDegrees = waypoint.facingDegrees;
    this.nextWaypointIndex = (this.nextWaypointIndex + 1) % this.posting.route.length;
  }

  /**
   * Chooses where to stand so the cart goes by with elbow room, and says
   * whether the round can go on meanwhile.
   */
  private makeWayForCart(): boolean {
    this.readSweep();
    this.measureCartPassing();
    if (!this.isInTheWay()) {
      this.wantedAside.x = 0;
      this.wantedAside.z = 0;
      return true;
    }
    const step = this.stepClearOfCart();
    if (step === undefined) {
      // no room on either side: stands where they are until the cart has gone
      this.wantedAside.x = this.aside.x;
      this.wantedAside.z = this.aside.z;
      return false;
    }
    this.wantedAside.x = -this.sweep.z * step;
    this.wantedAside.z = this.sweep.x * step;
    return this.hasSteppedAside() && !this.wouldWalkIntoPath(step);
  }

  /**
   * Measured from the round, not from wherever a step aside has taken them:
   * someone who has stepped clear must not read that as the cart having gone.
   */
  private measureCartPassing(): void {
    const { sweep, footprint, givesWayTo, passing } = this;
    const cart = givesWayTo.object3d.position;
    const middleAhead = footprint.middleAheadMeters;
    const fromCartX = this.onRoute.x + Math.sin(this.facingRadians) * middleAhead - cart.x;
    const fromCartZ = this.onRoute.z + Math.cos(this.facingRadians) * middleAhead - cart.z;
    passing.aheadMeters = fromCartX * sweep.x + fromCartZ * sweep.z;
    passing.besideMeters = -fromCartX * sweep.z + fromCartZ * sweep.x;
    passing.roomAcrossMeters =
      reachAcross(CART_FOOTPRINT, givesWayTo.headingRadians, sweep) +
      reachAcross(footprint, this.facingRadians, sweep) +
      ELBOW_ROOM_METERS;
    passing.roomAlongMeters =
      reachAlong(CART_FOOTPRINT, givesWayTo.headingRadians, sweep) +
      reachAlong(footprint, this.facingRadians, sweep) +
      ELBOW_ROOM_METERS;
  }

  private isInTheWay(): boolean {
    const { aheadMeters, besideMeters, roomAcrossMeters, roomAlongMeters } = this.passing;
    return (
      Math.abs(besideMeters) < roomAcrossMeters &&
      aheadMeters > -roomAlongMeters &&
      aheadMeters < roomAlongMeters + this.closingMps() * LOOKS_AHEAD_SECONDS
    );
  }

  /**
   * How far to step across the sweep: on the side already stood on if there is
   * room there, even a tight one, before crossing in front of the cart.
   */
  private stepClearOfCart(): number | undefined {
    const { besideMeters, roomAcrossMeters } = this.passing;
    const steppedMeters = -this.aside.x * this.sweep.z + this.aside.z * this.sweep.x;
    const standsBesideMeters = besideMeters + steppedMeters;
    if (Math.abs(standsBesideMeters) > KEEPS_ITS_SIDE_WITHIN_METERS) {
      this.keptSide = Math.sign(standsBesideMeters);
    }
    const gaps = [roomAcrossMeters, roomAcrossMeters - ELBOW_ROOM_METERS + SQUEEZE_ROOM_METERS];
    return [this.keptSide, -this.keptSide]
      .flatMap((side) => gaps.map((gap) => side * gap - besideMeters))
      .find((meters) => this.hasWayAside(meters));
  }

  private hasSteppedAside(): boolean {
    return (
      Math.hypot(this.wantedAside.x - this.aside.x, this.wantedAside.z - this.aside.z) <
      SETTLED_WITHIN_METERS
    );
  }

  /** Walking on beside the cart's path is safe; walking on toward it is not. */
  private wouldWalkIntoPath(step: number): boolean {
    const { heading, sweep } = this;
    const endsOnSide = Math.sign(this.passing.besideMeters + step);
    const nearsPath = (heading.x * sweep.z - heading.z * sweep.x) * endsOnSide;
    return nearsPath > NEARS_PATH_ABOVE;
  }

  private readSweep(): void {
    const velocity = this.givesWayTo.floorVelocity;
    const cartMps = Math.hypot(velocity.x, velocity.z);
    if (cartMps > CART_PARKED_BELOW_MPS) {
      this.sweep.x = velocity.x / cartMps;
      this.sweep.z = velocity.z / cartMps;
    } else if (this.isGoingSomewhere) {
      this.sweep.x = -this.heading.x;
      this.sweep.z = -this.heading.z;
    }
  }

  private closingMps(): number {
    const velocity = this.givesWayTo.floorVelocity;
    const cartMps = Math.hypot(velocity.x, velocity.z);
    const ownMps = this.isGoingSomewhere ? this.posting.walkingSpeedMps : 0;
    return (cartMps > CART_PARKED_BELOW_MPS ? cartMps : 0) + ownMps;
  }

  /** Whether every pace of a step this far across the sweep is on free floor. */
  private hasWayAside(meters: number): boolean {
    const paces = Math.ceil(Math.abs(meters) / WAY_ASIDE_CHECKED_EVERY_METERS);
    for (let pace = 1; pace <= paces; pace++) {
      const soFarMeters = (meters * pace) / paces;
      this.probe.x = this.onRoute.x - this.sweep.z * soFarMeters;
      this.probe.z = this.onRoute.z + this.sweep.x * soFarMeters;
      if (!this.canStandAt(this.probe)) {
        return false;
      }
    }
    return true;
  }

  private stepAside(deltaSeconds: number): void {
    const leftX = this.wantedAside.x - this.aside.x;
    const leftZ = this.wantedAside.z - this.aside.z;
    const leftMeters = Math.hypot(leftX, leftZ);
    if (leftMeters === 0) {
      return;
    }
    const share = Math.min(leftMeters, STEP_ASIDE_MPS * deltaSeconds) / leftMeters;
    this.aside.x += leftX * share;
    this.aside.z += leftZ * share;
  }

  private turnToFace(deltaSeconds: number): void {
    const wanted = this.isStandingToFace
      ? THREE.MathUtils.degToRad(this.standsFacingDegrees ?? 0)
      : Math.atan2(this.heading.x, this.heading.z);
    this.facingRadians = turnedToward(
      this.facingRadians,
      wanted,
      TURN_RATE_RADIANS_PER_SECOND * deltaSeconds
    );
    this.object3d.rotation.y = this.facingRadians;
  }
}

function approach(value: number, wanted: number, largestStep: number): number {
  return value + THREE.MathUtils.clamp(wanted - value, -largestStep, largestStep);
}

/** How far a footprint turned to this heading reaches to either side of a line in a direction. */
function reachAcross(footprint: Footprint, headingRadians: number, direction: FloorPoint): number {
  const { lengthways, sideways } = turnedAgainst(headingRadians, direction);
  return footprint.halfWidthMeters * lengthways + footprint.halfLengthMeters * sideways;
}

function reachAlong(footprint: Footprint, headingRadians: number, direction: FloorPoint): number {
  const { lengthways, sideways } = turnedAgainst(headingRadians, direction);
  return footprint.halfWidthMeters * sideways + footprint.halfLengthMeters * lengthways;
}

/** How much of a heading lies along a direction and how much across it, each 0 to 1. */
function turnedAgainst(
  headingRadians: number,
  direction: FloorPoint
): { lengthways: number; sideways: number } {
  const headingX = Math.sin(headingRadians);
  const headingZ = Math.cos(headingRadians);
  return {
    lengthways: Math.abs(headingX * direction.x + headingZ * direction.z),
    sideways: Math.abs(headingX * direction.z - headingZ * direction.x),
  };
}
