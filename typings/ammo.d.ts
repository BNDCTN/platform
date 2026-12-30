// Minimal typings for the subset of ammo.js (Bullet) this project uses.
// The npm build exports the Ammo namespace synchronously.
declare module "ammo.js" {
  namespace Ammo {
    class btVector3 {
      constructor(x?: number, y?: number, z?: number);
      x(): number;
      y(): number;
      z(): number;
      setValue(x: number, y: number, z: number): void;
      op_mul(scale: number): btVector3;
      length(): number;
    }

    class btQuaternion {
      constructor(x: number, y: number, z: number, w: number);
      x(): number;
      y(): number;
      z(): number;
      w(): number;
      setValue(x: number, y: number, z: number, w: number): void;
    }

    class btTransform {
      constructor();
      setIdentity(): void;
      setOrigin(origin: btVector3): void;
      setRotation(rotation: btQuaternion): void;
      getOrigin(): btVector3;
      getRotation(): btQuaternion;
    }

    class btMotionState {
      getWorldTransform(out: btTransform): void;
      setWorldTransform(transform: btTransform): void;
    }

    class btDefaultMotionState extends btMotionState {
      constructor(transform: btTransform);
    }

    class btCollisionShape {
      setMargin(margin: number): void;
      calculateLocalInertia(mass: number, inertia: btVector3): void;
    }

    class btBoxShape extends btCollisionShape {
      constructor(halfExtents: btVector3);
    }

    class btSphereShape extends btCollisionShape {
      constructor(radius: number);
    }

    class btConvexHullShape extends btCollisionShape {
      constructor();
      addPoint(point: btVector3, recalculateLocalAabb?: boolean): void;
    }

    class btCompoundShape extends btCollisionShape {
      constructor();
      addChildShape(localTransform: btTransform, shape: btCollisionShape): void;
    }

    class btCollisionObject {
      /** Raw emscripten heap pointer — stable identity for a body across wrapper instances. */
      ptr: number;
      getWorldTransform(): btTransform;
      setWorldTransform(transform: btTransform): void;
      getCollisionFlags(): number;
      setCollisionFlags(flags: number): void;
      setActivationState(state: number): void;
      setFriction(friction: number): void;
      setRestitution(restitution: number): void;
    }

    class btRigidBodyConstructionInfo {
      constructor(
        mass: number,
        motionState: btMotionState,
        shape: btCollisionShape,
        localInertia: btVector3
      );
    }

    class btRigidBody extends btCollisionObject {
      constructor(info: btRigidBodyConstructionInfo);
      getMotionState(): btMotionState;
      setDamping(linear: number, angular: number): void;
      /** Per-axis share of any torque or angular impulse the body accepts; zero freezes that axis. */
      setAngularFactor(factor: btVector3): void;
      setLinearVelocity(velocity: btVector3): void;
      getLinearVelocity(): btVector3;
      setAngularVelocity(velocity: btVector3): void;
      getAngularVelocity(): btVector3;
      applyCentralForce(force: btVector3): void;
      /** `relativePosition` is measured from the center of mass, in world axes. */
      applyForce(force: btVector3, relativePosition: btVector3): void;
      applyTorque(torque: btVector3): void;
      activate(forceActivation?: boolean): void;
      isActive(): boolean;
      setCcdMotionThreshold(threshold: number): void;
      setCcdSweptSphereRadius(radius: number): void;
    }

    class btPersistentManifold {
      getNumContacts(): number;
      getBody0(): btCollisionObject;
      getBody1(): btCollisionObject;
    }

    class btDefaultCollisionConfiguration {
      constructor();
    }

    class btCollisionDispatcher {
      constructor(configuration: btDefaultCollisionConfiguration);
      getNumManifolds(): number;
      getManifoldByIndexInternal(index: number): btPersistentManifold;
    }

    class btDbvtBroadphase {
      constructor();
    }

    class btSequentialImpulseConstraintSolver {
      constructor();
    }

    class btDiscreteDynamicsWorld {
      constructor(
        dispatcher: btCollisionDispatcher,
        broadphase: btDbvtBroadphase,
        solver: btSequentialImpulseConstraintSolver,
        configuration: btDefaultCollisionConfiguration
      );
      setGravity(gravity: btVector3): void;
      addRigidBody(body: btRigidBody, group?: number, mask?: number): void;
      removeRigidBody(body: btRigidBody): void;
      stepSimulation(timeStep: number, maxSubSteps?: number, fixedTimeStep?: number): void;
      rayTest(from: btVector3, to: btVector3, result: ClosestRayResultCallback): void;
    }

    /**
     * Keeps the nearest hit of one ray. It also keeps that hit's distance as
     * the reach of any later cast, and this build binds no way to reset it -
     * so one callback serves one ray.
     */
    class ClosestRayResultCallback {
      constructor(from: btVector3, to: btVector3);
      hasHit(): boolean;
      get_m_hitPointWorld(): btVector3;
      get_m_hitNormalWorld(): btVector3;
      get_m_collisionObject(): btCollisionObject;
      set_m_collisionFilterGroup(group: number): void;
      set_m_collisionFilterMask(mask: number): void;
    }

    function destroy(obj: unknown): void;
  }

  export default Ammo;
}
