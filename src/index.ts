import Engine from "@/core/Engine";
import DomHost from "@/ui/DomHost";
import FlightGame from "@/game/flight/FlightGame";

declare global {
  interface Window {
    /** exposed for console debugging */
    engine: Engine;
  }
}

const engine = new Engine();
const host = new DomHost({
  onResize: (width, height) => engine.resize(width, height),
});

host.attach(engine.renderer.domElement);
engine.input.setPointerSurface(engine.renderer.domElement);
engine.resize(host.viewportWidth, host.viewportHeight);
engine.onFrameStart = () => host.stats.begin();
engine.onFrameEnd = () => host.stats.end();

window.engine = engine;

engine.start(new FlightGame()).catch((error) => {
  console.error("Failed to start the game", error);
});
