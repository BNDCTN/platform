import * as THREE from "three";
import Ammo from "ammo.js";
import System from "./System";
import PhysicsBody, { CollisionFilter } from "./PhysicsBody";
import {
  BuiltShape,
  buildBoxShape,
  buildCompoundBoxShape,
  buildConvexHullShape,
  buildSphereShape,
} from "./shapes";
import EventBus from "@/core/EventBus";
import type { CollisionEvent, EngineEvents } from "@/core/events";
import type GameObject from "@/core/GameObject";

/** An activation state. Shares its value with the flag below by coincidence, not by meaning. */
const DISABLE_DEACTIVATION = 4;
/** btCollisionObject::CF_NO_CONTACT_RESPONSE - a collision flag: overlaps are reported, nothing is pushed. */
const NO_CONTACT_RESPONSE = 4;
/**
 * Broadphase filter bits. The first two are Bullet's own defaults for moving
 * and fixed bodies; the next two are ours, for bodies a ray passes through.
 * Fixed bodies never pair with each other, so their mask leaves both fixed
 * groups out.
 */
const MOVING_GROUP = 1;
const FIXED_GROUP = 2;
const UNSEEN_MOVING_GROUP = 64;
const UNSEEN_FIXED_GROUP = 128;
const EVERY_GROUP = -1;
const FIXED_BODY_MASK = EVERY_GROUP ^ FIXED_GROUP ^ UNSEEN_FIXED_GROUP;
const RAY_MASK = EVERY_GROUP ^ UNSEEN_MOVING_GROUP ^ UNSEEN_FIXED_GROUP;
/** Numeric contact-pair key base; supports up to this many bodies. */
const PAIR_KEY_BASE = 100000;

function pairKeyOf(a: PhysicsBody, b: PhysicsBody): number {
  return a.id < b.id ? a.id * PAIR_KEY_BASE + b.id : b.id * PAIR_KEY_BASE + a.id;
}

export interface BodyOptions {
  /** 0 (default) = static body. */
  mass?: number;
  friction?: number;
  restitution?: number;
  linearDamping?: number;
  angularDamping?: number;
  /** Keeps the body always simulated - for player vehicles that apply forces while at rest. */
  neverSleep?: boolean;
  /**
   * Stops the body turning at all, whatever hits it - for a character on foot,
   * which must stay upright and takes its facing from the camera, not from physics.
   */
  lockRotation?: boolean;
  /**
   * Sweeps the body between steps so it cannot pass through thin geometry.
   * Needed once a body can travel more than its own size in one fixed step.
   */
  continuousCollision?: { motionThreshold: number; sphereRadius: number };
  /**
   * Reports overlaps without blocking anything, for arrestor wires, catapults
   * and hit zones. Bullet skips static-static pairs, so a trigger only sees
   * bodies with mass.
   */
  trigger?: boolean;
  /**
   * Rays pass straight through - for a vehicle whose suspension rays start
   * inside its own hull. A trigger is never seen by rays, whatever this says.
   */
  unseenByRays?: boolean;
  /** Back-reference delivered with collision events. */
  entity?: GameObject;
}

/** What a ray struck. The caller owns it and passes it in, so a cast allocates nothing. */
export interface RayHit {
  readonly point: THREE.Vector3;
  /** Unit vector pointing out of the surface that was struck. */
  readonly normal: THREE.Vector3;
  /** Meters from the ray's start. */
  distance: number;
  body?: PhysicsBody;
}

export function createRayHit(): RayHit {
  return { point: new THREE.Vector3(), normal: new THREE.Vector3(), distance: 0 };
}

/**
 * Bodies must be created on an entity's root object (world transform == local),
 * positioned before creation and unrotated at creation time.
 */
export default class PhysicsSystem extends System {
  private readonly configuration = new Ammo.btDefaultCollisionConfiguration();
  private readonly dispatcher = new Ammo.btCollisionDispatcher(this.configuration);
  private readonly broadphase = new Ammo.btDbvtBroadphase();
  private readonly solver = new Ammo.btSequentialImpulseConstraintSolver();
  private readonly world = new Ammo.btDiscreteDynamicsWorld(
    this.dispatcher,
    this.broadphase,
    this.solver,
    this.configuration
  );

  private readonly scratchTransform = new Ammo.btTransform();
  private readonly scratchVector = new Ammo.btVector3(0, 0, 0);
  private readonly scratchRayEnd = new Ammo.btVector3(0, 0, 0);
  private readonly bodies: PhysicsBody[] = [];
  private readonly bodiesByPtr = new Map<number, PhysicsBody>();
  // separation events arrive as a pair key, which decodes to two ids
  private readonly bodiesById = new Map<number, PhysicsBody>();
  // two persistent sets swapped each step so contact tracking allocates nothing per frame
  private touchingPairs = new Set<number>();
  private previousTouchingPairs = new Set<number>();
  /**
   * Collisions wait here until the walk over Bullet's contact manifolds is done.
   * A handler that parks or removes a body makes Bullet drop its manifolds and
   * move the last ones into their places, so emitting mid-walk skips contacts.
   */
  private readonly collisionsToDeliver: CollisionEvent[] = [];
  private nextBodyId = 1;
  private centralGravity?: { center: THREE.Vector3; metersPerSecondSquared: number };

  constructor(private readonly events: EventBus<EngineEvents>) {
    super();
  }

  public setGravity(gravity: THREE.Vector3): void {
    this.centralGravity = undefined;
    this.setUniformGravity(gravity.x, gravity.y, gravity.z);
  }

  /**
   * Everything falls toward one point, with the same strength at any distance.
   * This ammo build cannot give a body a gravity of its own, so the world's is
   * switched off and each body is pulled by a force every step instead.
   */
  public setCentralGravity(center: THREE.Vector3, metersPerSecondSquared: number): void {
    this.centralGravity = { center: center.clone(), metersPerSecondSquared };
    this.setUniformGravity(0, 0, 0);
  }

  public step(fixedDeltaSeconds: number): void {
    this.pullTowardCenter();
    // maxSubSteps = 0: step exactly this delta; the accumulator lives in Time
    this.world.stepSimulation(fixedDeltaSeconds, 0);
    this.syncTransforms();
    this.emitNewContacts();
  }

  public createBoxBody(
    object3d: THREE.Object3D,
    options: BodyOptions = {},
    // pass a child here to collide with just that part (e.g. a turbine tower without its blades)
    boundsSource: THREE.Object3D = object3d
  ): PhysicsBody {
    return this.addBody(object3d, buildBoxShape(object3d, boundsSource), options);
  }

  public createCompoundBoxBody(
    root: THREE.Object3D,
    boundsSources: THREE.Object3D[],
    options: BodyOptions = {}
  ): PhysicsBody {
    return this.addBody(root, buildCompoundBoxShape(root, boundsSources), options);
  }

  public createConvexHullBody(root: THREE.Object3D, options: BodyOptions = {}): PhysicsBody {
    return this.addBody(root, buildConvexHullShape(root), options);
  }

  /** A ball around the object's origin; its radius is stated, not measured off a mesh. */
  public createSphereBody(
    object3d: THREE.Object3D,
    radiusMeters: number,
    options: BodyOptions = {}
  ): PhysicsBody {
    return this.addBody(object3d, buildSphereShape(radiusMeters), options);
  }

  /**
   * The nearest surface between two points, written into `hit`. False when the
   * way is clear, and `hit` is then left as it was. Triggers and bodies made
   * `unseenByRays` are passed through.
   */
  public raycast(from: THREE.Vector3, to: THREE.Vector3, hit: RayHit): boolean {
    this.scratchVector.setValue(from.x, from.y, from.z);
    this.scratchRayEnd.setValue(to.x, to.y, to.z);
    // one callback per ray: see the note on ClosestRayResultCallback in typings/ammo.d.ts
    const nearest = new Ammo.ClosestRayResultCallback(this.scratchVector, this.scratchRayEnd);
    nearest.set_m_collisionFilterMask(RAY_MASK);
    this.world.rayTest(this.scratchVector, this.scratchRayEnd, nearest);

    const struck = nearest.hasHit();
    if (struck) {
      const point = nearest.get_m_hitPointWorld();
      const normal = nearest.get_m_hitNormalWorld();
      hit.point.set(point.x(), point.y(), point.z());
      hit.normal.set(normal.x(), normal.y(), normal.z()).normalize();
      hit.distance = hit.point.distanceTo(from);
      hit.body = this.bodiesByPtr.get(nearest.get_m_collisionObject().ptr);
    }
    Ammo.destroy(nearest);
    return struck;
  }

  /**
   * Teleports a body back to `position`, level and at rest. The motion state is
   * written too, otherwise the next sync would restore the old transform.
   */
  public resetBody(body: PhysicsBody, position: THREE.Vector3): void {
    this.scratchTransform.setIdentity();
    this.scratchVector.setValue(position.x, position.y, position.z);
    this.scratchTransform.setOrigin(this.scratchVector);
    body.native.setWorldTransform(this.scratchTransform);
    body.motionState.setWorldTransform(this.scratchTransform);

    this.scratchVector.setValue(0, 0, 0);
    body.native.setLinearVelocity(this.scratchVector);
    body.native.setAngularVelocity(this.scratchVector);
    // no clearForces: this ammo build does not bind it, and Bullet empties the
    // force accumulator at the end of every step anyway
    body.native.activate();

    // syncTransforms only runs on the next step, so place the object now - or
    // this frame still draws, and the camera still frames, the old pose
    body.object3d.position.copy(position);
    body.object3d.quaternion.identity();
  }

  /**
   * Takes a body out of the simulation without destroying it, for an entity
   * parked in a pool. One left in keeps falling, colliding and reporting
   * contacts unseen, and its transform keeps overwriting the object's.
   *
   * Parking one that was touching something ends that contact, so a
   * `separation` follows on the next step.
   */
  public setBodyEnabled(body: PhysicsBody, enabled: boolean): void {
    if (body.enabled === enabled) {
      return;
    }
    body.enabled = enabled;
    if (enabled) {
      this.world.addRigidBody(body.native, body.filter.group, body.filter.mask);
      body.native.activate();
    } else {
      this.world.removeRigidBody(body.native);
    }
  }

  public removeBody(body: PhysicsBody): void {
    const index = this.bodies.indexOf(body);
    if (index === -1) {
      return;
    }
    this.bodies.splice(index, 1);
    this.bodiesByPtr.delete(body.native.ptr);
    this.bodiesById.delete(body.id);
    if (body.enabled) {
      this.world.removeRigidBody(body.native);
    }
    Ammo.destroy(body.native);
    Ammo.destroy(body.motionState);
    Ammo.destroy(body.shape);
    body.childShapes.forEach((childShape) => Ammo.destroy(childShape));
  }

  public dispose(): void {
    [...this.bodies].forEach((body) => this.removeBody(body));
    Ammo.destroy(this.scratchTransform);
    Ammo.destroy(this.scratchVector);
    Ammo.destroy(this.scratchRayEnd);
    Ammo.destroy(this.world);
    Ammo.destroy(this.solver);
    Ammo.destroy(this.broadphase);
    Ammo.destroy(this.dispatcher);
    Ammo.destroy(this.configuration);
  }

  private setUniformGravity(x: number, y: number, z: number): void {
    const vector = new Ammo.btVector3(x, y, z);
    this.world.setGravity(vector);
    Ammo.destroy(vector);
  }

  private pullTowardCenter(): void {
    if (!this.centralGravity) {
      return;
    }
    const { center, metersPerSecondSquared } = this.centralGravity;
    for (const body of this.bodies) {
      // a sleeping body is not integrated; Bullet's own gravity skips it the same way
      if (body.mass === 0 || !body.enabled || !body.native.isActive()) {
        continue;
      }
      const { x, y, z } = body.object3d.position;
      const distance = Math.hypot(center.x - x, center.y - y, center.z - z);
      if (distance === 0) {
        continue;
      }
      const newtonsPerMeter = (body.mass * metersPerSecondSquared) / distance;
      this.scratchVector.setValue(
        (center.x - x) * newtonsPerMeter,
        (center.y - y) * newtonsPerMeter,
        (center.z - z) * newtonsPerMeter
      );
      body.native.applyCentralForce(this.scratchVector);
    }
  }

  private addBody(
    object3d: THREE.Object3D,
    builtShape: BuiltShape,
    options: BodyOptions
  ): PhysicsBody {
    const { mass = 0, entity } = options;
    const { shape, children } = builtShape;

    const motionState = this.createMotionState(object3d);
    const native = this.createRigidBody(shape, motionState, mass);
    this.applyBodyOptions(native, options);

    const filter = collisionFilterFor(options);
    this.world.addRigidBody(native, filter.group, filter.mask);
    const body = new PhysicsBody(
      this.nextBodyId++,
      native,
      shape,
      children,
      motionState,
      object3d,
      mass,
      filter,
      entity
    );
    this.bodies.push(body);
    this.bodiesByPtr.set(native.ptr, body);
    this.bodiesById.set(body.id, body);
    return body;
  }

  private createMotionState(object3d: THREE.Object3D): Ammo.btDefaultMotionState {
    object3d.updateMatrixWorld(true);
    const position = object3d.getWorldPosition(new THREE.Vector3());
    const rotation = object3d.getWorldQuaternion(new THREE.Quaternion());

    const origin = new Ammo.btVector3(position.x, position.y, position.z);
    const quaternion = new Ammo.btQuaternion(rotation.x, rotation.y, rotation.z, rotation.w);
    const transform = new Ammo.btTransform();
    transform.setIdentity();
    transform.setOrigin(origin);
    transform.setRotation(quaternion);
    const motionState = new Ammo.btDefaultMotionState(transform);

    Ammo.destroy(origin);
    Ammo.destroy(quaternion);
    Ammo.destroy(transform);
    return motionState;
  }

  private createRigidBody(
    shape: Ammo.btCollisionShape,
    motionState: Ammo.btMotionState,
    mass: number
  ): Ammo.btRigidBody {
    const inertia = new Ammo.btVector3(0, 0, 0);
    if (mass > 0) {
      shape.calculateLocalInertia(mass, inertia);
    }
    const info = new Ammo.btRigidBodyConstructionInfo(mass, motionState, shape, inertia);
    const native = new Ammo.btRigidBody(info);
    Ammo.destroy(info);
    Ammo.destroy(inertia);
    return native;
  }

  private applyBodyOptions(native: Ammo.btRigidBody, options: BodyOptions): void {
    const {
      mass = 0,
      friction,
      restitution,
      linearDamping = 0,
      angularDamping = 0,
      neverSleep = false,
      lockRotation = false,
      continuousCollision,
      trigger = false,
    } = options;

    if (trigger) {
      native.setCollisionFlags(native.getCollisionFlags() | NO_CONTACT_RESPONSE);
    }
    if (mass > 0 && neverSleep) {
      native.setActivationState(DISABLE_DEACTIVATION);
    }
    if (lockRotation) {
      this.scratchVector.setValue(0, 0, 0);
      native.setAngularFactor(this.scratchVector);
    }
    if (friction !== undefined) {
      native.setFriction(friction);
    }
    if (restitution !== undefined) {
      native.setRestitution(restitution);
    }
    native.setDamping(linearDamping, angularDamping);
    if (continuousCollision) {
      native.setCcdMotionThreshold(continuousCollision.motionThreshold);
      native.setCcdSweptSphereRadius(continuousCollision.sphereRadius);
    }
  }

  private syncTransforms(): void {
    for (const body of this.bodies) {
      if (body.mass === 0 || !body.enabled) {
        continue;
      }
      body.motionState.getWorldTransform(this.scratchTransform);
      const origin = this.scratchTransform.getOrigin();
      const rotation = this.scratchTransform.getRotation();
      body.object3d.position.set(origin.x(), origin.y(), origin.z());
      body.object3d.quaternion.set(rotation.x(), rotation.y(), rotation.z(), rotation.w());
    }
  }

  private emitNewContacts(): void {
    const current = this.previousTouchingPairs;
    current.clear();

    this.queuePairsThatBeganTouching(current);
    this.deliverQueuedCollisions(current);
    this.emitSeparations(current);
    this.previousTouchingPairs = this.touchingPairs;
    this.touchingPairs = current;
  }

  private queuePairsThatBeganTouching(current: Set<number>): void {
    // emptied here too: a handler that threw last step left its queue behind
    this.collisionsToDeliver.length = 0;

    const manifoldCount = this.dispatcher.getNumManifolds();
    for (let i = 0; i < manifoldCount; i++) {
      const manifold = this.dispatcher.getManifoldByIndexInternal(i);
      if (manifold.getNumContacts() === 0) {
        continue;
      }
      const a = this.bodiesByPtr.get(manifold.getBody0().ptr);
      const b = this.bodiesByPtr.get(manifold.getBody1().ptr);
      if (!a || !b) {
        continue;
      }
      const key = pairKeyOf(a, b);
      // Bullet may hold several manifolds for one pair
      if (current.has(key)) {
        continue;
      }
      current.add(key);
      if (!this.touchingPairs.has(key)) {
        this.collisionsToDeliver.push({ a, b });
      }
    }
  }

  private deliverQueuedCollisions(current: Set<number>): void {
    for (const collision of this.collisionsToDeliver) {
      if (this.isSimulated(collision.a) && this.isSimulated(collision.b)) {
        this.events.emit("collision", collision);
      } else {
        // an earlier handler this step parked or removed one of them: nobody
        // hears of this contact, so nobody is owed its separation either
        current.delete(pairKeyOf(collision.a, collision.b));
      }
    }
    this.collisionsToDeliver.length = 0;
  }

  private isSimulated(body: PhysicsBody): boolean {
    return body.enabled && this.bodiesById.get(body.id) === body;
  }

  private emitSeparations(current: Set<number>): void {
    for (const key of this.touchingPairs) {
      if (current.has(key)) {
        continue;
      }
      const a = this.bodiesById.get(Math.floor(key / PAIR_KEY_BASE));
      const b = this.bodiesById.get(key % PAIR_KEY_BASE);
      // a body removed while touching leaves a key that no longer resolves
      if (a && b) {
        this.events.emit("separation", { a, b });
      }
    }
  }
}

function collisionFilterFor({ mass = 0, trigger = false, unseenByRays = false }: BodyOptions): CollisionFilter {
  const unseen = trigger || unseenByRays;
  if (mass > 0) {
    return { group: unseen ? UNSEEN_MOVING_GROUP : MOVING_GROUP, mask: EVERY_GROUP };
  }
  return { group: unseen ? UNSEEN_FIXED_GROUP : FIXED_GROUP, mask: FIXED_BODY_MASK };
}
