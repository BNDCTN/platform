import * as THREE from "three";
import type { Part } from "@/core/lowpoly/lowPoly";
import { FIGURE_JOINTS, FigureParts } from "@/game/logistics/models/figure";

/** Turns a part table into something drawable; the entity that owns the figure owns the meshes too. */
export type PartAssembler = (parts: readonly Part[], castsShadows: boolean) => THREE.Object3D;

/** Arms at the sides, free to swing, or both hands on a bar in front of the waist. */
export type ArmPose = "hanging" | "onHandle";

const radians = THREE.MathUtils.degToRad;
const { lerp } = THREE.MathUtils;

/** Two steps: left foot forward and back again. An adult's step is about 0.7 m. */
const STRIDE_METERS = 1.4;
/** At or above this speed the limbs swing their full arc; slower, proportionally less. */
const FULL_GAIT_SPEED_MPS = 1.1;
const GAIT_SETTLES_IN_SECONDS = 0.12;
/**
 * Half as wide again as a real walk: the camera is 26 m up, where a true
 * stride is two pixels and a figure only slides.
 */
const HIP_SWING_RADIANS = radians(32);
/** How far the knee of the leg coming forward folds as the foot passes under the body. */
const KNEE_FOLD_RADIANS = radians(64);
const SHOULDER_SWING_RADIANS = radians(26);
const ELBOW_AT_REST_RADIANS = radians(10);
/** Added on the arm swinging forward, the way a walker's forearm comes up. */
const ELBOW_FOLD_RADIANS = radians(36);
const ELBOW_ON_HANDLE_RADIANS = radians(90);
/** The shoulders turn against the hips, which is most of what a walk looks like from above. */
const SHOULDER_TWIST_RADIANS = radians(8);
const SWAY_RADIANS = radians(2);
/** The body rises this much as the legs pass each other. */
const BOB_METERS = 0.035;
const WALKING_LEAN_RADIANS = radians(4);
const BREATHS_PER_SECOND = 0.3;
/** Fraction of its height the body swells by while standing. */
const BREATH_DEPTH = 0.012;

const REACH_SHOULDER_RADIANS = radians(58);
const REACH_ELBOW_RADIANS = radians(25);
const REACH_LEAN_RADIANS = radians(9);

/** Both forearms up in front, as over a chart or a keyboard. */
const WORK_SHOULDER_RADIANS = radians(20);
const WORK_ELBOW_RADIANS = radians(74);
const WORK_HAND_TRAVEL_RADIANS = radians(7);
const WORK_HAND_BEATS_PER_SECOND = 1.6;
const WORK_NOD_RADIANS = radians(16);
const WORK_SETTLES_IN_SECONDS = 0.3;

const HEAD_TURNS_IN_SECONDS = 0.22;
const HEAD_TURNS_UP_TO_RADIANS = radians(80);
/** Someone standing with nothing to do looks about, this far each way. */
const IDLE_GLANCE_RADIANS = radians(22);
const IDLE_GLANCES_PER_SECOND = 0.12;

const TURN = Math.PI * 2;
const LEFT = 0;
const RIGHT = 1;
/** Facing +z a figure's left is +x. Each side leads one half of the stride. */
const SIDES = [
  { x: 1, lead: 1 },
  { x: -1, lead: -1 },
];

interface Limb {
  /** The hip or the shoulder. */
  root: THREE.Group;
  /** The knee or the elbow. */
  bend: THREE.Group;
}

/**
 * A person whose limbs swing with the ground they actually cover, so the feet
 * never slide: the stride is advanced by distance, not by the clock.
 */
export default class Figure {
  public readonly root = new THREE.Group();

  /** Everything above the hips, which bobs and leans while the feet stay on the floor. */
  private readonly upperBody = new THREE.Group();
  private readonly head = new THREE.Group();
  private readonly legs: Limb[];
  private readonly arms: Limb[];

  private strideTurns = 0;
  /** 0 standing to 1 at a full walk. */
  private gait = 0;
  private reachShare = 0;
  /** 0 hands down to 1 hands at work. */
  private work = 0;
  private isWorking = false;
  private looksToward?: number;
  private clockTurns: number;

  /**
   * @param outOfStepTurns 0 to 1: where in a breath and a glance this figure
   * starts, so a room of them does not move as one.
   */
  constructor(
    parts: FigureParts,
    assemble: PartAssembler,
    private readonly armPose: ArmPose,
    outOfStepTurns = 0
  ) {
    const joints = FIGURE_JOINTS;
    this.clockTurns = outOfStepTurns;
    this.legs = SIDES.map(({ x }) =>
      limb(
        assemble(parts.thigh, false),
        assemble(parts.shin, false),
        new THREE.Vector3(x * joints.hipHalfWidthMeters, joints.hipHeightMeters, 0),
        joints.kneeBelowHipMeters
      )
    );
    this.arms = SIDES.map(({ x }, side) =>
      limb(
        assemble(parts.upperArm, false),
        assemble(
          side === LEFT ? [...parts.forearm, ...parts.heldInLeftHand] : parts.forearm,
          false
        ),
        new THREE.Vector3(
          x * joints.shoulderHalfWidthMeters,
          joints.shoulderHeightMeters - joints.hipHeightMeters,
          0
        ),
        joints.elbowBelowShoulderMeters
      )
    );
    this.head.add(assemble(parts.head, true));
    this.head.position.y = joints.neckHeightMeters - joints.hipHeightMeters;

    // hung from the hips, so a lean bends the figure there and not at the ankles
    const body = assemble(parts.body, true);
    body.position.y = -joints.hipHeightMeters;
    this.upperBody.add(body, this.head, ...this.arms.map((arm) => arm.root));
    this.upperBody.position.y = joints.hipHeightMeters;
    this.root.add(this.upperBody, ...this.legs.map((leg) => leg.root));
  }

  /** 0 to 1 through moving one thing by hand: the right arm goes out and comes back. */
  public set reach(share: number) {
    this.reachShare = share;
  }

  /** Standing over something that takes both hands: a chart, a keyboard, a shelf. */
  public set isBusyWithHands(isBusy: boolean) {
    this.isWorking = isBusy;
  }

  /** Turns the head this far from straight ahead, positive to the left; nothing lets it wander. */
  public set lookToward(turnRadians: number | undefined) {
    this.looksToward = turnRadians;
  }

  public animate(deltaSeconds: number, speedMps: number): void {
    this.strideTurns += (speedMps * deltaSeconds) / STRIDE_METERS;
    this.clockTurns += deltaSeconds;
    this.gait = eased(
      this.gait,
      Math.min(1, speedMps / FULL_GAIT_SPEED_MPS),
      deltaSeconds,
      GAIT_SETTLES_IN_SECONDS
    );
    this.work = eased(this.work, this.isWorking ? 1 : 0, deltaSeconds, WORK_SETTLES_IN_SECONDS);

    const stride = this.strideTurns * TURN;
    const swing = Math.sin(stride) * this.gait;
    const passing = Math.cos(stride) * this.gait;
    const reach = Math.sin(this.reachShare * Math.PI);
    this.poseLegs(swing, passing);
    this.poseArms(swing, reach);
    this.poseTrunk(stride, swing, reach);
    this.poseHead(deltaSeconds);
  }

  private poseLegs(swing: number, passing: number): void {
    this.legs.forEach((leg, side) => {
      const { lead } = SIDES[side];
      leg.root.rotation.x = lead * swing * HIP_SWING_RADIANS;
      // a knee folds one way only, and only on the leg that is coming forward
      leg.bend.rotation.x = Math.max(0, -lead * passing) * KNEE_FOLD_RADIANS;
    });
  }

  private poseArms(swing: number, reach: number): void {
    const handBeat = Math.sin(this.clockTurns * WORK_HAND_BEATS_PER_SECOND * TURN);
    this.arms.forEach((arm, side) => {
      const { lead } = SIDES[side];
      const comingForward = Math.max(0, lead * swing);
      const isOnHandle = this.armPose === "onHandle";
      const walkingShoulder = isOnHandle ? 0 : -lead * swing * SHOULDER_SWING_RADIANS;
      const walkingElbow = isOnHandle
        ? ELBOW_ON_HANDLE_RADIANS
        : ELBOW_AT_REST_RADIANS + comingForward * ELBOW_FOLD_RADIANS;
      const workingElbow = WORK_ELBOW_RADIANS + lead * handBeat * WORK_HAND_TRAVEL_RADIANS;
      const reaches = side === RIGHT ? reach : 0;

      const shoulder = lerp(walkingShoulder, -WORK_SHOULDER_RADIANS, this.work);
      const elbow = lerp(walkingElbow, workingElbow, this.work);
      // a limb turned the negative way about x comes forward
      arm.root.rotation.x = lerp(shoulder, -REACH_SHOULDER_RADIANS, reaches);
      arm.bend.rotation.x = -lerp(elbow, REACH_ELBOW_RADIANS, reaches);
    });
  }

  private poseTrunk(stride: number, swing: number, reach: number): void {
    const standing = 1 - this.gait;
    const breath = BREATH_DEPTH * standing * Math.sin(this.clockTurns * BREATHS_PER_SECOND * TURN);
    this.upperBody.scale.y = 1 + breath;
    // highest with the legs together, which is twice a stride
    this.upperBody.position.y =
      FIGURE_JOINTS.hipHeightMeters + BOB_METERS * this.gait * (0.5 + 0.5 * Math.cos(stride * 2));
    this.upperBody.rotation.x = this.gait * WALKING_LEAN_RADIANS + reach * REACH_LEAN_RADIANS;
    // hands on a handle hold the shoulders square
    this.upperBody.rotation.y = this.armPose === "hanging" ? -swing * SHOULDER_TWIST_RADIANS : 0;
    this.root.rotation.z = swing * SWAY_RADIANS;
  }

  private poseHead(deltaSeconds: number): void {
    const atEase = (1 - this.gait) * (1 - this.work);
    const glance =
      Math.sin(this.clockTurns * IDLE_GLANCES_PER_SECOND * TURN) * IDLE_GLANCE_RADIANS * atEase;
    const wanted = THREE.MathUtils.clamp(
      this.looksToward ?? glance,
      -HEAD_TURNS_UP_TO_RADIANS,
      HEAD_TURNS_UP_TO_RADIANS
    );
    // the shoulders have already turned part of the way
    this.head.rotation.y = eased(
      this.head.rotation.y,
      wanted - this.upperBody.rotation.y,
      deltaSeconds,
      HEAD_TURNS_IN_SECONDS
    );
    this.head.rotation.x = this.looksToward === undefined ? this.work * WORK_NOD_RADIANS : 0;
  }
}

function limb(
  upper: THREE.Object3D,
  lower: THREE.Object3D,
  hangsFrom: THREE.Vector3,
  bendsBelowMeters: number
): Limb {
  const root = new THREE.Group();
  const bend = new THREE.Group();
  root.position.copy(hangsFrom);
  bend.position.y = -bendsBelowMeters;
  bend.add(lower);
  root.add(upper, bend);
  return { root, bend };
}

/** A value moved toward another so that the gap closes by about two thirds in the settling time. */
function eased(
  value: number,
  wanted: number,
  deltaSeconds: number,
  settlesInSeconds: number
): number {
  return value + (wanted - value) * (1 - Math.exp(-deltaSeconds / settlesInSeconds));
}
