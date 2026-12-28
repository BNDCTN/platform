import * as THREE from "three";
import Ammo from "ammo.js";
import System from "./System";
import PhysicsBody from "./PhysicsBody";
import { BuiltShape, buildBoxShape, buildCompoundBoxShape, buildConvexHullShape } from "./shapes";
import EventBus from "@/core/EventBus";
import type { CollisionEvent, EngineEvents } from "@/core/events";
import type GameObject from "@/core/GameObject";

/** An activation state. Shares its value with the flag below by coincidence, not by meaning. */
const DISABLE_DEACTIVATION = 4;
/** btCollisionObject::CF_NO_CONTACT_RESPONSE - a collision flag: overlaps are reported, nothing is pushed. */
const NO_CONTACT_RESPONSE = 4;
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
  /** Back-reference delivered with collision events. */
  entity?: GameObject;
}

/**
 * Owns the dynamics world: body lifecycle, fixed-step simulation, transform
 * sync and contact events. Shape construction lives in ./shapes.
 *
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

  constructor(private readonly events: EventBus<EngineEvents>) {
    super();
  }

  public setGravity(gravity: THREE.Vector3): void {
    const vector = new Ammo.btVector3(gravity.x, gravity.y, gravity.z);
    this.world.setGravity(vector);
    Ammo.destroy(vector);
  }

  public step(fixedDeltaSeconds: number): void {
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
      this.world.addRigidBody(body.native);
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
    Ammo.destroy(this.world);
    Ammo.destroy(this.solver);
    Ammo.destroy(this.broadphase);
    Ammo.destroy(this.dispatcher);
    Ammo.destroy(this.configuration);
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

    this.world.addRigidBody(native);
    const body = new PhysicsBody(
      this.nextBodyId++,
      native,
      shape,
      children,
      motionState,
      object3d,
      mass,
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

  /** Whatever was touching last step and is not in `current` has come apart. */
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
