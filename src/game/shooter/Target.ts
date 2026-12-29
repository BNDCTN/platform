import * as THREE from "three";
import Health from "@/core/Health";
import LowPolyObject from "@/core/lowpoly/LowPolyObject";
import { TARGET } from "./constants";
import type { Part } from "@/core/lowpoly/lowPoly";
import type PhysicsSystem from "@/core/systems/PhysicsSystem";

const UNHURT_TINT = new THREE.Color(0xffffff);
const HURT_TINT = new THREE.Color(0xff5a4f);

const BREATHS_PER_SECOND = 0.6;
/** Fraction of its height it swells and sinks by while idle. */
const BREATH_DEPTH = 0.025;
const FLINCH_SECONDS = 0.5;
/** Fraction of its height a hit squashes it by, before it springs back. */
const FLINCH_DEPTH = 0.3;
const FLINCH_BOUNCES = 2;

export default class Target extends LowPolyObject {
  public readonly health = new Health(TARGET.hitPoints);

  /** Scales from the feet, so squashing never lifts it off the floor or sinks it in. */
  private readonly posture = new THREE.Group();
  private breathPhase = Math.random();
  /** 1 on the frame it is hit, running down to 0. */
  private flinch = 0;

  constructor(
    private readonly physics: PhysicsSystem,
    private readonly standsAt: THREE.Vector3,
    private readonly critter: readonly Part[]
  ) {
    super();
  }

  public init(): void {
    const model = this.assemble(this.critter);
    if (!model.solid) {
      throw new Error("A target needs solid parts: its collider is measured from them.");
    }
    const bounds = new THREE.Box3().setFromObject(model.solid);
    const center = bounds.getCenter(new THREE.Vector3());
    const height = bounds.max.y - bounds.min.y;

    // the entity origin goes to the middle of the solid parts, so the body is a
    // plain box about its own center of mass
    model.root.position.set(-center.x, -bounds.min.y, -center.z);
    this.posture.position.y = -height / 2;
    this.posture.add(model.root);
    this.object3d.add(this.posture);
    this.object3d.position.set(this.standsAt.x, this.standsAt.y + height / 2, this.standsAt.z);

    this.trackBody(
      this.physics,
      this.physics.createBoxBody(
        this.object3d,
        {
          mass: TARGET.massKg,
          friction: 0.7,
          restitution: 0.15,
          entity: this,
        },
        model.solid
      )
    );
  }

  public update(deltaSeconds: number): void {
    this.breathPhase += deltaSeconds * BREATHS_PER_SECOND;
    this.flinch = Math.max(0, this.flinch - deltaSeconds / FLINCH_SECONDS);

    const breath = BREATH_DEPTH * Math.sin(this.breathPhase * Math.PI * 2);
    const recoil =
      -FLINCH_DEPTH * this.flinch * Math.cos((1 - this.flinch) * FLINCH_BOUNCES * Math.PI * 2);
    const tallness = 1 + breath + recoil;
    // what it loses in height it gains in girth, like something soft
    const girth = 1 / Math.sqrt(tallness);
    this.posture.scale.set(girth, tallness, girth);
  }

  /** True only on the hit that destroyed it. */
  public takeHit(damage: number): boolean {
    const destroyed = this.health.damage(damage);
    this.flinch = 1;
    this.showDamage();
    return destroyed;
  }

  /** Reddens as it weakens, so a half-killed target is obvious across the arena. */
  private showDamage(): void {
    this.paint.color.copy(HURT_TINT).lerp(UNHURT_TINT, this.health.fraction);
  }
}
