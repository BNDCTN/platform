import Engine from "@/core/Engine";
import DomHost from "@/ui/DomHost";
import FlightGame from "@/game/flight/FlightGame";
import ShooterGame from "@/game/shooter/ShooterGame";
import LogisticsGame from "@/game/logistics/LogisticsGame";
import type Game from "@/core/Game";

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

/** Three consumers of the same engine; `?game=shooter` or `?game=logistics` picks another. */
const GAMES: Record<string, () => Game> = {
  flight: () => new FlightGame(),
  shooter: () => new ShooterGame(),
  logistics: () => new LogisticsGame(),
};

const requested = new URLSearchParams(window.location.search).get("game") ?? "flight";
const createGame = GAMES[requested] ?? GAMES.flight;

engine.start(createGame()).catch((error) => {
  console.error("Failed to start the game", error);
});
