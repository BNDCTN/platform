import type World from "./World";
import type GameObject from "./GameObject";

/**
 * An entity that can be parked and brought back rather than built again.
 *
 * `World` only stops drawing and updating a sleeping entity - it holds opaque
 * handles and cannot reach a rigid body. So an entity that owns one must park
 * it here through `PhysicsSystem.setBodyEnabled`, or it keeps falling and
 * colliding out of sight while its transform overwrites wherever you put it.
 */
export interface Recyclable {
  /** Back in play: place it, start it moving, and re-enable its body. */
  recycle(): void;
  /** Parked: stop it and disable its body. */
  retire(): void;
}

/**
 * Keeps spent entities alive so firing one costs neither an allocation nor a
 * rigid body construction - the expensive half. Growing is the only thing that
 * builds, so it happens up front rather than mid-frame; an empty pool declines
 * instead of stalling.
 */
export default class EntityPool<T extends GameObject & Recyclable> {
  private readonly idle: T[] = [];

  constructor(
    private readonly world: World,
    private readonly create: () => T
  ) {}

  public get idleCount(): number {
    return this.idle.length;
  }

  /** Builds `count` entities and parks them. Size it to the expected rate. */
  public async grow(count: number): Promise<void> {
    const built = await Promise.all(
      Array.from({ length: count }, () => this.world.spawn(this.create()))
    );
    built.forEach((entity) => this.release(entity));
  }

  /**
   * Undefined once the pool is empty. Passing a lifetime hands the entity back
   * here when it runs out, rather than destroying it.
   */
  public acquire(lifetimeSeconds?: number): T | undefined {
    const entity = this.idle.pop();
    if (!entity) {
      return undefined;
    }
    this.world.wake(
      entity,
      lifetimeSeconds === undefined
        ? {}
        : { lifetime: { seconds: lifetimeSeconds, onExpire: this.expire } }
    );
    entity.recycle();
    return entity;
  }

  public release(entity: T): void {
    entity.retire();
    this.world.sleep(entity);
    this.idle.push(entity);
  }

  private expire = (entity: GameObject): void => {
    this.release(entity as T);
  };
}
