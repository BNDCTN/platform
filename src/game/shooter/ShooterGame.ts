import * as THREE from "three";
import Game from "@/core/Game";
import EngineContext from "@/core/EngineContext";
import EntityPool from "@/core/EntityPool";
import FirstPersonRig from "@/core/systems/rigs/FirstPersonRig";
import type { CollisionEvent } from "@/core/events";
import type PhysicsBody from "@/core/systems/PhysicsBody";
import ShooterHud from "./ui/ShooterHud";
import Arena from "./Arena";
import Scenery from "./Scenery";
import Cover from "./Cover";
import Blaster from "./Blaster";
import Player from "./Player";
import Target from "./Target";
import Projectile from "./Projectile";
import { CRITTERS } from "@/game/shooter/models/critters";
import {
  CAMERA_FAR,
  CAMERA_NEAR,
  GLOBAL_CONTEXT,
  PLAYER,
  PROJECTILE,
  SHOOTER_CONTEXTS,
  SHOOTER_GRAVITY_Y,
  SHOOTING_CONTEXT,
  targetPositions,
} from "./constants";

/**
 * Rounds leave the blaster, which sits low and right of the eye, so they are
 * aimed to cross the line of sight at this range: the middle rank from the
 * player's start. Nearer or farther they pass a hand's width off the crosshair.
 */
const SIGHTED_IN_AT_METRES = 47;
/**
 * Upward speed that makes the round's arc come back down through the line of
 * sight at that same range, the way a rifle's sights are zeroed. Without it a
 * round aimed at the middle of a back-rank critter lands at its feet.
 */
const SIGHT_LIFT_MPS =
  (-SHOOTER_GRAVITY_Y * SIGHTED_IN_AT_METRES) / PROJECTILE.muzzleSpeedMps / 2;
const BANNER_SECONDS = 1.6;
const MOUSE_HINT = "CLICK TO AIM  ·  ESC FREES THE MOUSE";

export default class ShooterGame implements Game {
  private readonly hud = new ShooterHud();

  private pool?: EntityPool<Projectile>;
  private blaster?: Blaster;
  private player?: Player;
  private targets: Target[] = [];
  private readonly wrecked: Target[] = [];
  private score = 0;
  private secondsUntilNextShot = 0;
  private bannerTimer = 0;
  private offCollision?: () => void;

  private readonly muzzle = new THREE.Vector3();
  private readonly aim = new THREE.Vector3();
  private readonly eye = new THREE.Vector3();
  private readonly pointOfAim = new THREE.Vector3();
  private readonly shotVelocity = new THREE.Vector3();

  public async load(ctx: EngineContext): Promise<void> {
    ctx.cameras.setClipPlanes(CAMERA_NEAR, CAMERA_FAR);
    ctx.physics.setGravity(new THREE.Vector3(0, SHOOTER_GRAVITY_Y, 0));
    Object.entries(SHOOTER_CONTEXTS).forEach(([name, bindings]) =>
      ctx.input.defineContext(name, bindings)
    );
    ctx.input.useContexts(GLOBAL_CONTEXT, SHOOTING_CONTEXT);
    ctx.input.capturePointer(true);

    await ctx.world.spawn(new Arena(ctx.physics, ctx.world.scene));
    await ctx.world.spawn(new Scenery());
    await ctx.world.spawn(new Cover(ctx.physics));
    await this.spawnTargets(ctx);

    this.pool = new EntityPool(ctx.world, () => new Projectile(ctx.physics));
    await this.pool.grow(PROJECTILE.poolSize);

    await this.placePlayer(ctx);
    await this.armPlayer(ctx);
    this.offCollision = ctx.events.on("collision", this.onCollision);
    this.showBanner("POP THE CRITTERS");
  }

  public update(deltaSeconds: number, ctx: EngineContext): void {
    if (ctx.input.wasPressed("resetArena")) {
      void this.resetArena(ctx);
    }
    this.advanceCooldown(deltaSeconds);
    if (ctx.input.isDown("fire")) {
      this.fire(ctx);
    }
    this.clearWrecks(ctx);
    this.hud.update(deltaSeconds);
    this.hud.setHint(ctx.input.isPointerCaptured ? "" : MOUSE_HINT);
    this.expireBanner(deltaSeconds);
    this.updateReadout();
  }

  public dispose(ctx: EngineContext): void {
    this.offCollision?.();
    this.hud.dispose();
    ctx.input.capturePointer(false);
    ctx.cameras.setRig(undefined);
    ctx.world.scene.remove(ctx.cameras.camera);
  }

  private async placePlayer(ctx: EngineContext): Promise<void> {
    const camera = ctx.cameras.camera;
    this.player = await ctx.world.spawn(new Player(ctx.physics, ctx.input, camera));

    // the rig keeps whichever way the camera already faces, so point it first
    this.player.eyePosition(camera.position);
    camera.lookAt(PLAYER.lookAt);
    ctx.cameras.setRig(
      new FirstPersonRig(ctx.input, this.player.object3d, {
        eyeOffset: Player.eyeOffset,
        maxLookDownDegrees: PLAYER.maxLookDownDegrees,
      })
    );
  }

  private async armPlayer(ctx: EngineContext): Promise<void> {
    const camera = ctx.cameras.camera;
    // three only draws what hangs off the scene, and the blaster hangs off the camera
    ctx.world.scene.add(camera);
    this.blaster = await ctx.world.spawn(new Blaster(camera));
  }

  private async spawnTargets(ctx: EngineContext): Promise<void> {
    this.targets = await Promise.all(
      targetPositions().map((standsAt, index) =>
        ctx.world.spawn(new Target(ctx.physics, standsAt, CRITTERS[index % CRITTERS.length]))
      )
    );
  }

  private async resetArena(ctx: EngineContext): Promise<void> {
    this.wrecked.length = 0;
    this.targets.forEach((target) => ctx.world.destroy(target));
    // before the targets come back: one spawning inside the player's collider
    // would be thrown clear by the solver, and the player with it
    this.player?.returnToStart();
    await this.spawnTargets(ctx);
    this.score = 0;
    this.showBanner("ARENA RESET");
  }

  private advanceCooldown(deltaSeconds: number): void {
    this.secondsUntilNextShot = Math.max(0, this.secondsUntilNextShot - deltaSeconds);
  }

  private fire(ctx: EngineContext): void {
    if (this.secondsUntilNextShot > 0 || !this.pool || !this.blaster || !this.player) {
      return;
    }
    const round = this.pool.acquire(PROJECTILE.lifetimeSeconds);
    if (!round) {
      // an empty pool declines rather than allocating mid-frame
      this.showBanner("OUT OF ROUNDS");
      return;
    }
    this.secondsUntilNextShot = PROJECTILE.secondsBetweenShots;

    const camera = ctx.cameras.camera;
    camera.getWorldDirection(this.aim);
    // the camera rig runs after this, so the camera is still where the last
    // frame drew it while the body has already moved on; a round has to start
    // from where the player is now, or a running player fires from behind
    // their own collider
    this.player.eyePosition(this.eye);
    this.blaster.muzzlePosition(this.muzzle).add(this.eye).sub(camera.position);
    this.pointOfAim.copy(this.eye).addScaledVector(this.aim, SIGHTED_IN_AT_METRES);
    this.shotVelocity
      .copy(this.pointOfAim)
      .sub(this.muzzle)
      .setLength(PROJECTILE.muzzleSpeedMps);
    this.shotVelocity.y += SIGHT_LIFT_MPS;
    round.launch(this.muzzle, this.shotVelocity);
    this.blaster.kick();
    this.hud.showShot();
  }

  private onCollision = ({ a, b }: CollisionEvent): void => {
    const round = entityOf(a, Projectile) ?? entityOf(b, Projectile);
    if (!round || !this.pool) {
      return;
    }
    // a round is spent whatever it hit; only a target also scores
    this.pool.release(round);

    const target = entityOf(a, Target) ?? entityOf(b, Target);
    if (!target) {
      return;
    }
    const destroyed = target.takeHit(PROJECTILE.damage);
    this.hud.showHit(destroyed);
    if (!destroyed) {
      return;
    }
    this.score += 1;
    // destroyed from the update pass: this same collision is still on its way
    // to other listeners, who would be handed a body already freed
    this.wrecked.push(target);
    this.showBanner(this.score === this.targets.length ? "ARENA CLEAR" : "HIT");
  };

  private clearWrecks(ctx: EngineContext): void {
    this.wrecked.splice(0).forEach((target) => ctx.world.destroy(target));
  }

  private showBanner(text: string): void {
    this.bannerTimer = BANNER_SECONDS;
    this.hud.setBanner(text);
  }

  private expireBanner(deltaSeconds: number): void {
    if (this.bannerTimer <= 0) {
      return;
    }
    this.bannerTimer -= deltaSeconds;
    if (this.bannerTimer <= 0) {
      this.hud.setBanner("");
    }
  }

  private updateReadout(): void {
    const standing = this.targets.filter((target) => target.health.isAlive).length;
    this.hud.setReadout(
      `SCORE ${this.score}   TARGETS ${standing}/${this.targets.length}   ` +
        `ROUNDS ${this.pool ? this.pool.idleCount : 0}/${PROJECTILE.poolSize}`
    );
  }
}

/** The entity behind a body, when it is the kind asked for. */
function entityOf<T>(body: PhysicsBody, kind: new (...args: never[]) => T): T | undefined {
  return body.entity instanceof kind ? body.entity : undefined;
}
