import * as THREE from "three";
import { CutRegion, cutRegionsOut } from "./meshSurgery";

/** Material slots of unwrapF16_details.fbx. */
const WING_MATERIAL = 1;
const TAIL_MATERIAL = 3;

const AFT = new THREE.Vector3(-1, 0, 0);
const AHEAD = new THREE.Vector3(1, 0, 0);
const UP = new THREE.Vector3(0, 1, 0);
const DOWN = new THREE.Vector3(0, -1, 0);
const STARBOARD = new THREE.Vector3(0, 0, 1);

/** Published F-16 travel limits, degrees. */
const TRAVEL = {
  flaperonDown: 20,
  flaperonUp: 23,
  stabilator: 21,
  stabilatorRollShare: 5,
  rudder: 30,
  leadingEdgeDown: 25,
  leadingEdgeUp: 2,
};
const LEADING_EDGE_DEGREES_PER_AOA_DEGREE = 1.4;
const LEADING_EDGE_TAKEOFF_DEGREES = 15;
/** Hydraulic actuators slew at about this rate. */
const ACTUATOR_DEGREES_PER_SECOND = 90;

interface SurfaceShape {
  /** Inboard end first, in entity meters on the starboard side. */
  hinge: readonly [THREE.Vector3, THREE.Vector3];
  towardFreeEdge: THREE.Vector3;
  /** Where the free edge goes at a positive deflection. */
  positiveSwing: THREE.Vector3;
  materialIndex: number;
  /** Bounds besides the hinge itself; each keeps the side its normal points to. */
  limits: readonly THREE.Plane[];
}

const keepAbove = (axis: THREE.Vector3, value: number): THREE.Plane =>
  new THREE.Plane(axis.clone(), -value);
const keepBelow = (axis: THREE.Vector3, value: number): THREE.Plane =>
  new THREE.Plane(axis.clone().negate(), value);

/**
 * Hinge lines are measured off the mesh, down the middle of the grooves its
 * author modeled; entity meters, with the airframe centered on z = 0.
 */
const FLAPERON: SurfaceShape = {
  hinge: [new THREE.Vector3(-0.15, 0.99, 1.075), new THREE.Vector3(-0.535, 1.01, 4.105)],
  towardFreeEdge: AFT,
  positiveSwing: DOWN,
  materialIndex: WING_MATERIAL,
  // the hinge plane runs on across the fuselage, so the far wing has to be fenced off
  limits: [keepAbove(STARBOARD, 1), keepBelow(STARBOARD, 4.105)],
};

const LEADING_EDGE_FLAP: SurfaceShape = {
  hinge: [new THREE.Vector3(2.065, 0.99, 1.365), new THREE.Vector3(-0.122, 1.0, 4.615)],
  towardFreeEdge: AHEAD,
  positiveSwing: DOWN,
  materialIndex: WING_MATERIAL,
  limits: [keepAbove(STARBOARD, 1)],
};

/** All-moving: the whole panel outboard of the fuselage turns on one spindle, which follows its 10 degree droop. */
const STABILATOR: SurfaceShape = {
  hinge: [new THREE.Vector3(-3.65, 0.87, 1.055), new THREE.Vector3(-3.65, 0.56, 2.835)],
  towardFreeEdge: AFT,
  positiveSwing: DOWN,
  materialIndex: TAIL_MATERIAL,
  limits: [keepAbove(STARBOARD, 0.95)],
};

const RUDDER: SurfaceShape = {
  hinge: [new THREE.Vector3(-3.02, 2.05, 0), new THREE.Vector3(-4.36, 4.02, 0)],
  towardFreeEdge: AFT,
  positiveSwing: STARBOARD,
  materialIndex: TAIL_MATERIAL,
  // between the fin's root fairing and its tip cap, and clear of the stabilators
  limits: [
    keepAbove(UP, 2.05),
    keepBelow(UP, 4.005),
    keepBelow(STARBOARD, 0.5),
    keepAbove(STARBOARD, -0.5),
  ],
};

export interface SurfaceCommands {
  /** +1 = nose up. */
  pitch: number;
  /** +1 = roll right. */
  roll: number;
  /** +1 = yaw right. */
  yaw: number;
  /** 0 = clean wing, 1 = takeoff and landing setting. */
  flaps: number;
  angleOfAttackDegrees: number;
}

class Surface {
  public readonly mount = new THREE.Group();
  public readonly region: CutRegion;

  private readonly leaf = new THREE.Group();
  /** Turning about the hinge by +1 radian swings the free edge this many radians the positive way. */
  private readonly swingSign: number;
  private deflectionDegrees = 0;

  constructor(shape: SurfaceShape) {
    const [inboard, outboard] = shape.hinge;
    const along = outboard.clone().sub(inboard).normalize();
    const acrossHinge = shape.towardFreeEdge
      .clone()
      .addScaledVector(along, -shape.towardFreeEdge.dot(along))
      .normalize();
    const thickness = new THREE.Vector3().crossVectors(along, acrossHinge);

    this.mount.position.copy(inboard);
    this.mount.quaternion.setFromRotationMatrix(
      new THREE.Matrix4().makeBasis(along, acrossHinge, thickness)
    );
    this.mount.add(this.leaf);
    this.mount.updateMatrix();

    this.swingSign = Math.sign(thickness.dot(shape.positiveSwing)) || 1;
    this.region = {
      planes: [new THREE.Plane().setFromNormalAndCoplanarPoint(acrossHinge, inboard), ...shape.limits],
      materialIndices: [shape.materialIndex],
      frame: this.mount.matrix.clone(),
    };
  }

  public attach(mesh: THREE.Mesh): void {
    this.leaf.add(mesh);
  }

  public moveToward(targetDegrees: number, deltaSeconds: number): void {
    const step = ACTUATOR_DEGREES_PER_SECOND * deltaSeconds;
    this.deflectionDegrees += THREE.MathUtils.clamp(
      targetDegrees - this.deflectionDegrees,
      -step,
      step
    );
    this.leaf.rotation.x = THREE.MathUtils.degToRad(this.deflectionDegrees) * this.swingSign;
  }
}

function mirroredToPort(shape: SurfaceShape): SurfaceShape {
  const mirror = (vector: THREE.Vector3): THREE.Vector3 =>
    new THREE.Vector3(vector.x, vector.y, -vector.z);
  return {
    ...shape,
    hinge: [mirror(shape.hinge[0]), mirror(shape.hinge[1])],
    limits: shape.limits.map((plane) => new THREE.Plane(mirror(plane.normal), plane.constant)),
  };
}

/** The model is one welded mesh, so its moving surfaces are cut out of it once at load and hung on pivots. */
export default class ControlSurfaces {
  private readonly flaperons = { port: new Surface(mirroredToPort(FLAPERON)), starboard: new Surface(FLAPERON) };
  private readonly leadingEdgeFlaps = [new Surface(LEADING_EDGE_FLAP), new Surface(mirroredToPort(LEADING_EDGE_FLAP))];
  private readonly stabilators = { port: new Surface(mirroredToPort(STABILATOR)), starboard: new Surface(STABILATOR) };
  private readonly rudder = new Surface(RUDDER);
  private readonly ownedGeometries: THREE.BufferGeometry[] = [];

  /**
   * `airframe` must already hang under `entityRoot`. Its geometry is replaced
   * by a copy with the surfaces removed; the original stays with the asset
   * cache, which other copies of the model still draw.
   */
  constructor(airframe: THREE.Mesh, entityRoot: THREE.Object3D) {
    const surfaces = this.all();
    entityRoot.updateMatrixWorld(true);
    const toEntity = entityRoot.matrixWorld.clone().invert().multiply(airframe.matrixWorld);

    const { remainder, pieces } = cutRegionsOut(
      airframe.geometry,
      toEntity,
      surfaces.map((surface) => surface.region)
    );
    airframe.geometry = remainder;
    this.ownedGeometries.push(remainder, ...pieces);

    surfaces.forEach((surface, index) => {
      const mesh = new THREE.Mesh(pieces[index], airframe.material);
      mesh.castShadow = airframe.castShadow;
      mesh.receiveShadow = airframe.receiveShadow;
      surface.attach(mesh);
      entityRoot.add(surface.mount);
    });
  }

  public update(deltaSeconds: number, commands: SurfaceCommands): void {
    const { pitch, roll, yaw, flaps, angleOfAttackDegrees } = commands;

    const droop = flaps * TRAVEL.flaperonDown;
    const aileron = roll * TRAVEL.flaperonDown;
    // rolling right lowers the starboard wing: its flaperon goes up, the port one down
    this.flaperons.starboard.moveToward(clampFlaperon(droop - aileron), deltaSeconds);
    this.flaperons.port.moveToward(clampFlaperon(droop + aileron), deltaSeconds);

    // nose up means trailing edges up, which is a negative deflection
    const elevator = -pitch * TRAVEL.stabilator;
    const differential = roll * TRAVEL.stabilatorRollShare;
    this.stabilators.starboard.moveToward(elevator - differential, deltaSeconds);
    this.stabilators.port.moveToward(elevator + differential, deltaSeconds);

    this.rudder.moveToward(yaw * TRAVEL.rudder, deltaSeconds);

    const leadingEdge = THREE.MathUtils.clamp(
      Math.max(
        flaps * LEADING_EDGE_TAKEOFF_DEGREES,
        angleOfAttackDegrees * LEADING_EDGE_DEGREES_PER_AOA_DEGREE
      ),
      -TRAVEL.leadingEdgeUp,
      TRAVEL.leadingEdgeDown
    );
    this.leadingEdgeFlaps.forEach((flap) => flap.moveToward(leadingEdge, deltaSeconds));
  }

  public dispose(): void {
    this.ownedGeometries.forEach((geometry) => geometry.dispose());
    this.ownedGeometries.length = 0;
  }

  private all(): Surface[] {
    return [
      this.flaperons.port,
      this.flaperons.starboard,
      ...this.leadingEdgeFlaps,
      this.stabilators.port,
      this.stabilators.starboard,
      this.rudder,
    ];
  }
}

function clampFlaperon(degrees: number): number {
  return THREE.MathUtils.clamp(degrees, -TRAVEL.flaperonUp, TRAVEL.flaperonDown);
}
