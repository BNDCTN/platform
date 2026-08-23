import * as THREE from "three";
import GameObject from "./GameObject";

export default class World {
  public readonly scene = new THREE.Scene();

  private readonly entities: GameObject[] = [];

  public async spawn<T extends GameObject>(entity: T): Promise<T> {
    try {
      await entity.init();
    } catch (error) {
      // init may already have acquired a physics body; without this the body
      // keeps stepping forever, unreachable from the entity registry
      entity.dispose();
      throw error;
    }
    this.scene.add(entity.object3d);
    this.entities.push(entity);
    return entity;
  }

  public destroy(entity: GameObject): void {
    const index = this.entities.indexOf(entity);
    if (index === -1) {
      return;
    }
    this.entities.splice(index, 1);
    this.scene.remove(entity.object3d);
    entity.dispose();
  }

  public update(deltaSeconds: number): void {
    for (let i = 0; i < this.entities.length; i++) {
      this.entities[i].update(deltaSeconds);
    }
  }

  public fixedUpdate(deltaSeconds: number): void {
    for (let i = 0; i < this.entities.length; i++) {
      this.entities[i].fixedUpdate(deltaSeconds);
    }
  }

  public dispose(): void {
    for (const entity of [...this.entities]) {
      this.destroy(entity);
    }
  }
}
