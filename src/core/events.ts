import type PhysicsBody from "./systems/PhysicsBody";

/** Emitted once when two bodies begin touching, not every step they stay in contact. */
export interface CollisionEvent {
  a: PhysicsBody;
  b: PhysicsBody;
}

export type EngineEvents = {
  collision: CollisionEvent;
};
