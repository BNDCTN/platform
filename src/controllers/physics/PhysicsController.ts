import * as THREE from "three";
import Program from "program";
import BaseController from "../base";
import Ammo from "ammo.js";

(window as any).Ammo = Ammo;

export default class PhysicsController extends BaseController {
  private physicsUniverse: any;
  private tmpTransformation: any;
  private rigidBodies: any[] = [];

  constructor(private readonly program: Program) {
    super();
  }

  public initialize(): void {
    this.tmpTransformation = new Ammo.btTransform();
    this.initPhysicsUniverse();
  }

  public update(deltaTime?: number | undefined): void {
    this.physicsUniverse.stepSimulation(deltaTime, 1);

    for (let i = 0; i < this.rigidBodies.length; i++) {
      const Graphics_Obj = this.rigidBodies[i] as any;
      const Physics_Obj = Graphics_Obj.userData.physicsBody;
      const motionState = Physics_Obj.getMotionState();

      if (motionState) {
        motionState.getWorldTransform(this.tmpTransformation);

        const new_pos = this.tmpTransformation.getOrigin();
        const new_qua = this.tmpTransformation.getRotation();

        Graphics_Obj.position.set(new_pos.x(), new_pos.y(), new_pos.z());
        Graphics_Obj.quaternion.set(
          new_qua.x(),
          new_qua.y(),
          new_qua.z(),
          new_qua.w()
        );
      }
    }
  }

  public createRigidBodyBox(
    obj: THREE.Object3D,
    mass: number = 0,
    quaternion: THREE.Quaternion = new THREE.Quaternion(0, 0, 0, 1)
  ) {
    const structColShape = this.createCollisionBoxShape(obj);
    this.createRigidBody(obj, mass, quaternion, structColShape);
  }

  public createRigidBodySphere(
    obj: THREE.Mesh,
    mass: number = 0,
    quaternion: THREE.Quaternion = new THREE.Quaternion(0, 0, 0, 1)
  ) {
    const structColShape = this.createCollisionSphereShape(obj);
    this.createRigidBody(obj, mass, quaternion, structColShape);
  }

  private createRigidBody(
    obj: THREE.Object3D,
    mass: number = 0,
    quaternion: THREE.Quaternion,
    structColShape: any
  ) {
    const defaultMotionState = this.createBtDefaultMotionState(obj, quaternion);
    const localInertia = new Ammo.btVector3(0, 0, 0);

    structColShape.calculateLocalInertia(mass, localInertia);

    const rBodyInfo = new Ammo.btRigidBodyConstructionInfo(
      mass,
      defaultMotionState,
      structColShape,
      localInertia
    );
    const rBody = new Ammo.btRigidBody(rBodyInfo);

    this.physicsUniverse.addRigidBody(rBody);
    obj.userData.physicsBody = rBody;
    this.rigidBodies.push(obj);

    rBody.setFriction(4);
    rBody.setRollingFriction(10);
    rBody.setActivationState(4);
  }

  private createBtDefaultMotionState(
    obj: THREE.Object3D,
    quaternion: THREE.Quaternion = new THREE.Quaternion(0, 0, 0, 1)
  ) {
    const transform = new Ammo.btTransform();
    transform.setIdentity();
    transform.setOrigin(
      new Ammo.btVector3(obj.position.x, obj.position.y, obj.position.z)
    );
    transform.setRotation(
      new Ammo.btQuaternion(
        quaternion.x,
        quaternion.y,
        quaternion.z,
        quaternion.w
      )
    );
    return new Ammo.btDefaultMotionState(transform);
  }

  private createCollisionBoxShape(obj: THREE.Object3D) {
    const boundingBox = new THREE.Box3().setFromObject(obj);
    const dimensions = new THREE.Vector3();

    boundingBox.getSize(dimensions);

    const structColShape = new Ammo.btBoxShape(
      new Ammo.btVector3(
        dimensions.x * 0.5,
        dimensions.y * 0.5,
        dimensions.z * 0.5
      )
    );
    structColShape.setMargin(0.05);
    return structColShape;
  }

  private createCollisionSphereShape(obj: THREE.Mesh) {
    const structColShape = new Ammo.btSphereShape(
      (obj.geometry as THREE.SphereGeometry).parameters.radius
    );
    structColShape.setMargin(0.05);
    return structColShape;
  }

  private initPhysicsUniverse() {
    const collisionConfiguration = new Ammo.btDefaultCollisionConfiguration();
    const dispatcher = new Ammo.btCollisionDispatcher(collisionConfiguration);
    const overlappingPairCache = new Ammo.btDbvtBroadphase();
    const solver = new Ammo.btSequentialImpulseConstraintSolver();

    this.physicsUniverse = new Ammo.btDiscreteDynamicsWorld(
      dispatcher,
      overlappingPairCache,
      solver,
      collisionConfiguration
    );

    this.physicsUniverse.setGravity(new Ammo.btVector3(0, -75, 0));
  }
}
