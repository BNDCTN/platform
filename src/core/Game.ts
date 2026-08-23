import type EngineContext from "./EngineContext";

/** dispose must undo everything load did. */
export default interface Game {
  load(ctx: EngineContext): Promise<void>;
  update?(deltaSeconds: number, ctx: EngineContext): void;
  dispose(ctx: EngineContext): void;
}
