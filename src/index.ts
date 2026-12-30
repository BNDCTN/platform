import Engine, { EngineOptions } from "@/core/Engine";
import DomHost from "@/ui/DomHost";
import type Game from "@/core/Game";

declare global {
  interface Window {
    /** exposed for console debugging */
    engine: Engine;
  }
}

interface GameEntry {
  load: () => Promise<{ default: new () => Game }>;
  engine?: EngineOptions;
}

const GAMES_BY_PATH: Record<string, GameEntry> = {
  flight: {
    load: () => import(/* webpackChunkName: "flight" */ "@/game/flight/FlightGame"),
    // sea and sky fill every pixel of the view: multisampling all of it costs more than the scene itself
    engine: { render: { antialias: false } },
  },
  shooter: {
    load: () => import(/* webpackChunkName: "shooter" */ "@/game/shooter/ShooterGame") },
  logistics: {
    load: () => import(/* webpackChunkName: "logistics" */ "@/game/logistics/LogisticsGame"),
  },
};
const GAME_AT_THE_ROOT = "logistics";

const [requested = GAME_AT_THE_ROOT] = window.location.pathname.split("/").filter(Boolean);
const chosen = Object.hasOwn(GAMES_BY_PATH, requested)
  ? GAMES_BY_PATH[requested]
  : GAMES_BY_PATH[GAME_AT_THE_ROOT];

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

chosen
  .load()
  .then(({ default: ChosenGame }) => engine.start(new ChosenGame()))
  .catch((error) => {
    console.error("Failed to start the game", error);
  });
