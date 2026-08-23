import * as THREE from "three";
import GameObject from "@/core/GameObject";
import f16ModelUrl from "@/assets/models/unwrapF16_details.fbx";
import FlightModel from "./FlightModel";
import { F16_MASS, F16_SPAWN } from "./constants";
import type PhysicsSystem from "@/core/systems/PhysicsSystem";
import type AssetSystem from "@/core/systems/AssetSystem";
import type InputSystem from "@/core/systems/InputSystem";
import type PhysicsBody from "@/core/systems/PhysicsBody";

// x/y measured from the model's rearmost vertices; z = 0 because the model is
// shifted so the nozzle centerline is the entity origin
const NOZZLE_LOCAL_POSITION = new THREE.Vector3(-4.39, 0.89, 0);
const FLAME_LENGTH = 2.8;
const FLAME_VISIBLE_ABOVE_THROTTLE = 0.02;
const FLICKER_RADIANS_PER_SECOND = 30;

const NEUTRAL_CONTROLS = { pitch: 0, roll: 0, yaw: 0 };

export interface Attitude {
  /** 0 = North (-Z), 90 = East (+X). */
  headingDegrees: number;
  /** Positive = nose up. */
  pitchDegrees: number;
  /** Negative = right wing down (matches the CCW horizon rotation in the ADI). */
  rollDegrees: number;
}

interface Exhaust {
  flame: THREE.Mesh;
  halo: THREE.Mesh;
  core: THREE.Mesh;
  light: THREE.PointLight;
  flameMaterial: THREE.MeshBasicMaterial;
  haloMaterial: THREE.MeshBasicMaterial;
  coreMaterial: THREE.MeshBasicMaterial;
}

export default class F16 extends GameObject {
  public readonly flightModel = new FlightModel();
  /**
   * False while the spectator camera owns the shared WASD keys: the stick and
   * throttle stop responding, but the engine holds its current setting.
   */
  public controlsEnabled = true;

  private body?: PhysicsBody;
  private exhaust?: Exhaust;
  private flickerPhase = 0;

  private readonly velocity = new THREE.Vector3();
  private readonly forwardDirection = new THREE.Vector3();
  private readonly upDirection = new THREE.Vector3();
  private readonly rightDirection = new THREE.Vector3();
  private readonly attitude: Attitude = { headingDegrees: 0, pitchDegrees: 0, rollDegrees: 0 };

  constructor(
    private readonly physics: PhysicsSystem,
    private readonly assets: AssetSystem,
    private readonly input: InputSystem
  ) {
    super();
  }

  public async init(): Promise<void> {
    const model = await this.assets.loadModel(f16ModelUrl);
    // raw FBX is 1612 units nose to tail; a real F-16C is 15.06 m
    model.scale.setScalar(15.06 / 1612.4);
    // align the FUSELAGE axis with the entity origin so the chase camera sits
    // dead astern; the raw FBX z extent is asymmetric because of the wings
    model.position.z = -1.03;
    model.traverse((child) => {
      if ((child as THREE.Mesh).isMesh) {
        this.enableShadows(child as THREE.Mesh);
      }
    });
    this.object3d.add(model);
    this.object3d.position.set(F16_SPAWN.x, F16_SPAWN.y, F16_SPAWN.z);

    this.body = this.trackBody(
      this.physics,
      this.physics.createConvexHullBody(this.object3d, {
        mass: F16_MASS,
        // low friction stands in for landing-gear wheels; belly-sliding friction would cancel the thrust
        friction: 0.15,
        linearDamping: 0.01,
        angularDamping: 0.9,
        neverSleep: true,
        // at cruise the jet covers more than a crate's width per physics step
        continuousCollision: { motionThreshold: 3.7, sphereRadius: 1.9 },
        entity: this,
      })
    );

    this.exhaust = this.buildExhaust();
  }

  public update(deltaSeconds: number): void {
    this.updateExhaust(deltaSeconds);
  }

  public fixedUpdate(deltaSeconds: number): void {
    if (!this.body) {
      return;
    }
    if (!this.controlsEnabled) {
      this.flightModel.applyForcesForFixedStep(this.body, NEUTRAL_CONTROLS);
      return;
    }
    this.flightModel.updateThrottle(this.input.axis("throttleUp", "throttleDown"), deltaSeconds);
    this.flightModel.applyForcesForFixedStep(this.body, {
      pitch: this.input.axis("pitchUp", "pitchDown"),
      roll: this.input.axis("rollRight", "rollLeft"),
      yaw: this.input.axis("yawRight", "yawLeft"),
    });
  }

  public get throttle(): number {
    return this.flightModel.throttle;
  }

  public get speed(): number {
    return this.body ? this.body.getLinearVelocity(this.velocity).length() : 0;
  }

  public get altitude(): number {
    return this.object3d.position.y;
  }

  /** Heading, pitch and roll from one shared set of axis transforms. Reuses one result object. */
  public getAttitude(): Attitude {
    const rotation = this.object3d.quaternion;
    this.forwardDirection.set(1, 0, 0).applyQuaternion(rotation);
    this.rightDirection.set(0, 0, 1).applyQuaternion(rotation);
    this.upDirection.set(0, 1, 0).applyQuaternion(rotation);

    this.attitude.headingDegrees = THREE.MathUtils.euclideanModulo(
      THREE.MathUtils.radToDeg(Math.atan2(this.forwardDirection.x, -this.forwardDirection.z)),
      360
    );
    this.attitude.pitchDegrees = THREE.MathUtils.radToDeg(
      Math.asin(THREE.MathUtils.clamp(this.forwardDirection.y, -1, 1))
    );
    this.attitude.rollDegrees = THREE.MathUtils.radToDeg(
      Math.atan2(this.rightDirection.y, this.upDirection.y)
    );
    return this.attitude;
  }

  /** Afterburner brightness and length track the throttle, with a subtle flicker. */
  private updateExhaust(deltaSeconds: number): void {
    if (!this.exhaust) {
      return;
    }
    const { flame, halo, core, light, flameMaterial, haloMaterial, coreMaterial } = this.exhaust;
    const throttle = this.flightModel.throttle;

    this.flickerPhase += deltaSeconds * FLICKER_RADIANS_PER_SECOND;
    const flicker =
      0.85 + 0.15 * Math.sin(this.flickerPhase) * Math.sin(this.flickerPhase * 1.7);

    const running = throttle > FLAME_VISIBLE_ABOVE_THROTTLE;
    flame.visible = running;
    halo.visible = running;
    core.visible = running;

    flameMaterial.opacity = 0.55 * throttle * flicker;
    haloMaterial.opacity = 0.22 * throttle * flicker;
    coreMaterial.opacity = 0.8 * throttle * flicker;
    light.intensity = 3 * throttle * flicker;

    flame.scale.set(0.6 + 0.5 * throttle, 0.35 + 1.05 * throttle, 0.6 + 0.5 * throttle);
    halo.scale.set(1.1 + 0.7 * throttle, 0.3 + 0.85 * throttle, 1.1 + 0.7 * throttle);
  }

  private buildExhaust(): Exhaust {
    const group = new THREE.Group();
    group.position.copy(NOZZLE_LOCAL_POSITION);

    const fadeTexture = this.trackTexture(createFadeTexture());
    const flameGeometry = this.trackGeometry(
      new THREE.ConeBufferGeometry(0.47, FLAME_LENGTH, 16, 1, true)
    );
    // base at the nozzle, apex trailing along local +Y
    flameGeometry.translate(0, FLAME_LENGTH / 2, 0);

    const flameMaterial = this.track(createGlowMaterial(0x8fc3ff, fadeTexture));
    const haloMaterial = this.track(createGlowMaterial(0x4d8cff, fadeTexture));
    const coreMaterial = this.track(createGlowMaterial(0xbfe0ff));

    const flame = new THREE.Mesh(flameGeometry, flameMaterial);
    const halo = new THREE.Mesh(flameGeometry, haloMaterial);
    // +Y (apex) turns to -X: the flame trails behind the jet
    flame.rotation.z = Math.PI / 2;
    halo.rotation.z = Math.PI / 2;

    const core = new THREE.Mesh(
      this.trackGeometry(new THREE.SphereBufferGeometry(0.37, 12, 12)),
      coreMaterial
    );

    const light = new THREE.PointLight(0x7fb2ff, 0, 14);
    light.position.set(-0.93, 0, 0);

    group.add(flame, halo, core, light);
    this.object3d.add(group);

    return { flame, halo, core, light, flameMaterial, haloMaterial, coreMaterial };
  }
}

function createGlowMaterial(
  color: number,
  alphaMap?: THREE.Texture
): THREE.MeshBasicMaterial {
  return new THREE.MeshBasicMaterial({
    color,
    alphaMap,
    transparent: true,
    opacity: 0,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
}

/** Vertical white-to-black gradient; as alphaMap it fades the flame toward its tip. */
function createFadeTexture(): THREE.CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = 2;
  canvas.height = 64;

  const context = canvas.getContext("2d");
  if (context) {
    const gradient = context.createLinearGradient(0, canvas.height, 0, 0);
    gradient.addColorStop(0, "#ffffff");
    gradient.addColorStop(0.35, "#999999");
    gradient.addColorStop(1, "#000000");
    context.fillStyle = gradient;
    context.fillRect(0, 0, canvas.width, canvas.height);
  }
  return new THREE.CanvasTexture(canvas);
}
