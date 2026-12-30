import Time from "./Time";
import World from "./World";
import EventBus from "./EventBus";
import { EngineEvents } from "./events";
import Game from "./Game";
import EngineContext from "./EngineContext";
import System from "./systems/System";
import PhysicsSystem from "./systems/PhysicsSystem";
import RenderSystem, { RenderOptions } from "./systems/RenderSystem";
import CameraSystem from "./systems/CameraSystem";
import InputSystem from "./systems/InputSystem";
import AssetSystem from "./systems/AssetSystem";
import AudioSystem from "./systems/AudioSystem";

export interface EngineOptions {
  render?: RenderOptions;
}

export default class Engine implements EngineContext {
  public readonly events = new EventBus<EngineEvents>();
  public readonly time = new Time();
  public readonly world = new World();
  public readonly input = new InputSystem();
  public readonly assets = new AssetSystem();
  public readonly physics = new PhysicsSystem(this.events);
  public readonly cameras = new CameraSystem();
  public readonly renderer: RenderSystem;
  public readonly audio = new AudioSystem();

  public onFrameStart?: () => void;
  public onFrameEnd?: () => void;

  private readonly systems: System[];

  private game?: Game;
  private running = false;
  private disposed = false;
  private frameHandle = 0;

  constructor(options: EngineOptions = {}) {
    this.renderer = new RenderSystem(options.render);
    this.systems = [
      this.input,
      this.assets,
      this.physics,
      this.cameras,
      this.renderer,
      this.audio,
    ];
  }

  public async start(game: Game): Promise<void> {
    this.systems.forEach((system) => system.initialize());
    this.game = game;
    await game.load(this);
    // dispose() may have been called while assets were loading
    if (this.disposed) {
      return;
    }
    this.running = true;
    this.frameHandle = requestAnimationFrame(this.frame);
  }

  public resize(width: number, height: number): void {
    this.renderer.setSize(width, height);
    this.cameras.resize(width, height);
  }

  public dispose(): void {
    this.disposed = true;
    this.running = false;
    cancelAnimationFrame(this.frameHandle);
    this.game?.dispose(this);
    this.game = undefined;
    this.world.dispose();
    [...this.systems].reverse().forEach((system) => system.dispose());
    this.events.clear();
  }

  private frame = (nowMs: number): void => {
    if (!this.running) {
      return;
    }
    this.onFrameStart?.();
    this.time.advance(nowMs);

    while (this.time.consumeFixedStep()) {
      this.world.fixedUpdate(Time.FIXED_STEP_SECONDS);
      this.physics.step(Time.FIXED_STEP_SECONDS);
    }

    const deltaSeconds = this.time.deltaSeconds;
    this.world.update(deltaSeconds);
    this.game?.update?.(deltaSeconds, this);
    this.cameras.update(deltaSeconds);
    this.audio.update(deltaSeconds);
    this.renderer.holdFrameRate(this.time.frameSeconds);
    this.renderer.render(this.world.scene, this.cameras.camera);
    this.input.endFrame();

    this.onFrameEnd?.();
    this.frameHandle = requestAnimationFrame(this.frame);
  };
}
