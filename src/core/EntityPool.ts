import type World from "./World";
import type GameObject from "./GameObject";

/**
 * `World` only stops drawing and updating a sleeping entity - it cannot reach a
 * rigid body. An entity that owns one must disable it in `retire` and re-enable
 * it in `recycle` through `PhysicsSystem.setBodyEnabled`, or it keeps falling
 * and colliding out of sight.
 */
export interface Recyclable {
  recycle(): void;
  retire(): void;
}

export default class EntityPool<T extends GameObject & Recyclable> {
  private readonly idle: T[] = [];

  constructor(
    private readonly world: World,
    private readonly create: () => T
  ) {}

  public get idleCount(): number {
    return this.idle.length;
  }

  /** The only place entities are built, so call it up front, sized to the expected rate. */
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
