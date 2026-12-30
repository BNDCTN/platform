import Engine, { EngineOptions } from "@/core/Engine";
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

interface GameEntry {
  create: () => Game;
  engine?: EngineOptions;
}

const GAMES: Record<string, GameEntry> = {
  // sea and sky fill every pixel of the view: multisampling all of it costs more than the scene itself
  flight: { create: () => new FlightGame(), engine: { render: { antialias: false } } },
  shooter: { create: () => new ShooterGame() },
  logistics: { create: () => new LogisticsGame() },
};

const requested = new URLSearchParams(window.location.search).get("game") ?? "flight";
const chosen = GAMES[requested] ?? GAMES.flight;

const engine = new Engine(chosen.engine);
const host = new DomHost({
  onResize: (width, height) => engine.resize(width, height),
});

host.attach(engine.renderer.domElement);
engine.input.setPointerSurface(engine.renderer.domElement);
engine.resize(host.viewportWidth, host.viewportHeight);
engine.onFrameStart = () => host.stats.begin();
engine.onFrameEnd = () => host.stats.end();

window.engine = engine;

engine.start(chosen.create()).catch((error) => {
  console.error("Failed to start the game", error);
});
