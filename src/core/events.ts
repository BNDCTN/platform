import type PhysicsBody from "./systems/PhysicsBody";

/** The pair of bodies a contact event concerns. */
export interface CollisionEvent {
  a: PhysicsBody;
  b: PhysicsBody;
}

export type EngineEvents = {
  /** Emitted once when two bodies begin touching, not every step they stay in contact. */
  collision: CollisionEvent;
  /** Emitted once when they come apart - the half a trigger volume needs to know you left. */
  separation: CollisionEvent;
};
