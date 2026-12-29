import type World from "./World";
import type Time from "./Time";
import type EventBus from "./EventBus";
import type { EngineEvents } from "./events";
import type PhysicsSystem from "./systems/PhysicsSystem";
import type AssetSystem from "./systems/AssetSystem";
import type InputSystem from "./systems/InputSystem";
import type CameraSystem from "./systems/CameraSystem";
import type RenderSystem from "./systems/RenderSystem";
import type AudioSystem from "./systems/AudioSystem";

export default interface EngineContext {
  readonly world: World;
  readonly time: Time;
  readonly events: EventBus<EngineEvents>;
  readonly physics: PhysicsSystem;
  readonly assets: AssetSystem;
  readonly input: InputSystem;
  readonly cameras: CameraSystem;
  readonly renderer: RenderSystem;
  readonly audio: AudioSystem;
}
