import type PhysicsBody from "./systems/PhysicsBody";

export interface CollisionEvent {
  a: PhysicsBody;
  b: PhysicsBody;
}

export type EngineEvents = {
  /** Emitted once when two bodies begin touching, not every step they stay in contact. */
  collision: CollisionEvent;
  /** Emitted once when they come apart. */
  separation: CollisionEvent;
};
