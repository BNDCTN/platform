import * as THREE from "three";
import GameObject from "./GameObject";

export interface SpawnOptions {
  /** Expire the entity automatically after a set time. */
  lifetime?: {
    seconds: number;
    /** What expiry does. Destroying it is the default; a pool takes it back instead. */
    onExpire?: (entity: GameObject) => void;
  };
}

export default class World {
  public readonly scene = new THREE.Scene();

  private readonly entities: GameObject[] = [];
  /** Alive and owned, but out of the scene and unstepped - where pooled entities wait. */
  private readonly dormant: GameObject[] = [];
  private readonly remainingLifetimes = new Map<GameObject, number>();
  private readonly expiryActions = new Map<GameObject, (entity: GameObject) => void>();
  private readonly expired: GameObject[] = [];

  public async spawn<T extends GameObject>(entity: T, options: SpawnOptions = {}): Promise<T> {
    try {
      await entity.init();
    } catch (error) {
      // init may already have acquired a physics body; without this the body
      // keeps stepping forever, unreachable from the entity registry
      entity.dispose();
      throw error;
    }
    this.activate(entity, options);
    return entity;
  }

  /** Out of the scene and the update loops, but not disposed - it can come back. */
  public sleep(entity: GameObject): void {
    if (!remove(this.entities, entity)) {
      return;
    }
    this.forgetLifetime(entity);
    this.scene.remove(entity.object3d);
    this.dormant.push(entity);
  }

  public wake(entity: GameObject, options: SpawnOptions = {}): void {
    if (!remove(this.dormant, entity)) {
      return;
    }
    this.activate(entity, options);
  }

  public destroy(entity: GameObject): void {
    if (!remove(this.entities, entity) && !remove(this.dormant, entity)) {
      return;
    }
    this.forgetLifetime(entity);
    this.scene.remove(entity.object3d);
    entity.dispose();
  }

  public update(deltaSeconds: number): void {
    for (let i = 0; i < this.entities.length; i++) {
      this.entities[i].update(deltaSeconds);
    }
    this.expireLifetimes(deltaSeconds);
  }

  public fixedUpdate(deltaSeconds: number): void {
    for (let i = 0; i < this.entities.length; i++) {
      this.entities[i].fixedUpdate(deltaSeconds);
    }
  }

  public dispose(): void {
    for (const entity of [...this.entities, ...this.dormant]) {
      this.destroy(entity);
    }
  }

  private activate(entity: GameObject, options: SpawnOptions): void {
    this.scene.add(entity.object3d);
    this.entities.push(entity);
    const { lifetime } = options;
    if (!lifetime) {
      return;
    }
    this.remainingLifetimes.set(entity, lifetime.seconds);
    if (lifetime.onExpire) {
      this.expiryActions.set(entity, lifetime.onExpire);
    }
  }

  private forgetLifetime(entity: GameObject): void {
    this.remainingLifetimes.delete(entity);
    this.expiryActions.delete(entity);
  }

  /** Expiry runs after the update pass, so the loop above never walks a mutated list. */
  private expireLifetimes(deltaSeconds: number): void {
    if (this.remainingLifetimes.size === 0) {
      return;
    }
    this.expired.length = 0;
    for (const [entity, remaining] of this.remainingLifetimes) {
      const left = remaining - deltaSeconds;
      if (left > 0) {
        this.remainingLifetimes.set(entity, left);
      } else {
        this.expired.push(entity);
      }
    }

    for (const entity of this.expired) {
      const onExpire = this.expiryActions.get(entity);
      this.forgetLifetime(entity);
      if (onExpire) {
        onExpire(entity);
      } else {
        this.destroy(entity);
      }
    }
  }
}

function remove<T>(list: T[], item: T): boolean {
  const index = list.indexOf(item);
  if (index === -1) {
    return false;
  }
  list.splice(index, 1);
  return true;
}
