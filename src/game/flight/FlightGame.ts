import * as THREE from "three";
import { GUI } from "dat.gui";
import Game from "@/core/Game";
import EngineContext from "@/core/EngineContext";
import GameObject from "@/core/GameObject";
import ChaseRig from "@/core/systems/rigs/ChaseRig";
import FreeFlyRig from "@/core/systems/rigs/FreeFlyRig";
import type { CollisionEvent } from "@/core/events";
import FlightHud from "./ui/FlightHud";
import F16 from "./F16";
import Contrails from "./Contrails";
import FlightModel from "./FlightModel";
import Sky from "./environment/Sky";
import Lights from "./environment/Lights";
import Carrier from "./environment/Carrier";
import WaterSurface from "./environment/WaterSurface";
import WindTurbine from "./environment/WindTurbine";
import Crate from "./environment/Crate";
import { DECK_BOW_X, DECK_TOP_Y } from "./deckLayout";
import {
  FLIGHT_CONTEXT,
  FLIGHT_GRAVITY_Y,
  GLOBAL_CONTEXT,
  INPUT_CONTEXTS,
  SPECTATOR_CONTEXT,
} from "./constants";
import { toKilometresPerHour } from "./units";

// offshore wind farm, well off the port beam
const TURBINE_POSITIONS = [
  new THREE.Vector3(-130, 0, -243),
  new THREE.Vector3(56, 0, -299),
  new THREE.Vector3(243, 0, -252),
  new THREE.Vector3(411, 0, -336),
];

/** Crate wall standing on the deck at the end of the runway. */
const CRATE_WALL = {
  x: DECK_BOW_X - 24,
  /** Metres per side; a crate this size runs to a few hundred kilograms. */
  crateSize: 2.8,
  columns: 8,
  rows: 5,
  crateMass: 400,
};

const WARNING_SECONDS = 1.5;
// spawn settle and gentle deck contact stay silent; only forceful impacts warn
const CONTACT_WARNING_MIN_SPEED = 40;

const CHASE_HEIGHT_RATIO = 0.3;
const SCENE_EXPOSURE = 0.44;
/** Near enough for the deck under the nose, far enough for the horizon haze. */
const CAMERA_NEAR = 0.1;
const CAMERA_FAR = 4600;

/** Numeric FlightModel fields, so a typo in the GUI table fails to compile. */
type FlightModelTunable = {
  [K in keyof FlightModel]: FlightModel[K] extends number ? K : never;
}[keyof FlightModel];

const FLIGHT_TUNABLES: ReadonlyArray<{ key: FlightModelTunable; min: number; max: number }> = [
  { key: "maxThrust", min: 0, max: 300000 },
  { key: "liftSlope", min: 0, max: 300 },
  { key: "dragCoefficient", min: 0, max: 3 },
  { key: "inducedDragFactor", min: 0, max: 0.02 },
  { key: "crossDragCoefficient", min: 0, max: 150 },
  { key: "pitchTorque", min: 0, max: 1500000 },
  { key: "rollTorque", min: 0, max: 4000000 },
  { key: "yawTorque", min: 0, max: 800000 },
  { key: "fullAuthoritySpeed", min: 10, max: 200 },
  { key: "weathervaneTorque", min: 0, max: 40000 },
  { key: "maxLoadFactor", min: 1, max: 12 },
  { key: "throttleChangePerSecond", min: 0, max: 1 },
  { key: "throttleDecayPerSecond", min: 0, max: 1 },
];

type CameraMode = "chase" | "free";

export default class FlightGame implements Game {
  private readonly gui = new GUI();
  private readonly hud = new FlightHud();
  private readonly cameraOptions: { mode: CameraMode; distance: number } = {
    mode: "chase",
    distance: 19,
  };

  private f16?: F16;
  private contrails?: Contrails;
  private chaseRig?: ChaseRig;
  private offCollision?: () => void;
  private warningTimer = 0;
  private lastThrottlePercent?: number;

  public async load(ctx: EngineContext): Promise<void> {
    ctx.renderer.setToneMapping(THREE.ACESFilmicToneMapping, SCENE_EXPOSURE);
    ctx.cameras.setClipPlanes(CAMERA_NEAR, CAMERA_FAR);
    ctx.physics.setGravity(new THREE.Vector3(0, FLIGHT_GRAVITY_Y, 0));

    Object.entries(INPUT_CONTEXTS).forEach(([name, bindings]) =>
      ctx.input.defineContext(name, bindings)
    );

    // spawned first: its sunDirection drives the light, shadows, and water glare
    const sky = await ctx.world.spawn(new Sky(ctx.world.scene));
    await this.spawnEssentials(ctx, sky.sunDirection);
    await this.spawnScenery(ctx);

    this.setCamera(ctx, this.cameraOptions.mode);
    this.buildGui(ctx);
    this.offCollision = ctx.events.on("collision", this.onCollision);
  }

  public update(deltaSeconds: number, ctx: EngineContext): void {
    if (ctx.input.wasPressed("respawn")) {
      this.respawn();
    }
    this.updateInstruments();
    this.expireWarning(deltaSeconds);
  }

  public dispose(ctx: EngineContext): void {
    this.offCollision?.();
    this.gui.destroy();
    this.hud.dispose();
    ctx.cameras.setRig(undefined);
  }

  /** Without these the world is not flyable, so a failure aborts the load. */
  private async spawnEssentials(ctx: EngineContext, sunDirection: THREE.Vector3): Promise<void> {
    const [f16] = await Promise.all([
      ctx.world.spawn(new F16(ctx.physics, ctx.assets, ctx.input, ctx.audio)),
      ctx.world.spawn(new Carrier(ctx.assets, ctx.physics)),
      ctx.world.spawn(new WaterSurface(ctx.assets, ctx.physics, sunDirection)),
      ctx.world.spawn(new Lights(sunDirection)),
    ]);
    this.f16 = f16;
  }

  /** Decoration: losing one prop costs a prop, not the session. */
  private async spawnScenery(ctx: EngineContext): Promise<void> {
    const props: Promise<GameObject>[] = [
      ...TURBINE_POSITIONS.map((position) =>
        ctx.world.spawn(new WindTurbine(ctx.physics, position))
      ),
      ...crateWallPositions().map((position) =>
        ctx.world.spawn(
          new Crate(ctx.physics, position, CRATE_WALL.crateSize, CRATE_WALL.crateMass)
        )
      ),
    ];

    // trails read the plane's wingtips, so they exist only once it does
    if (this.f16) {
      props.push(
        ctx.world.spawn(new Contrails(this.f16, ctx.cameras)).then((contrails) => {
          this.contrails = contrails;
          return contrails;
        })
      );
    }

    await Promise.all(
      props.map((spawn) =>
        spawn.catch((error) => console.error("Scenery prop failed to load:", error))
      )
    );
  }

  private updateInstruments(): void {
    if (!this.f16) {
      return;
    }
    const throttlePercent = Math.round(this.f16.throttle * 100);
    if (throttlePercent !== this.lastThrottlePercent) {
      this.lastThrottlePercent = throttlePercent;
      this.hud.setInfo(`THR ${throttlePercent}%`);
    }

    const attitude = this.f16.getAttitude();
    this.hud.setHeading(attitude.headingDegrees);
    this.hud.setAttitude(attitude.pitchDegrees, attitude.rollDegrees);
    this.hud.setAltitude(this.f16.altitude);
    this.hud.setSpeed(toKilometresPerHour(this.f16.speed));
  }

  private respawn(): void {
    this.f16?.respawn();
    // the old trail would otherwise stretch from the crash site to the deck
    this.contrails?.clear();
    this.showWarning("RESPAWN");
  }

  private showWarning(text: string): void {
    this.warningTimer = WARNING_SECONDS;
    this.hud.setWarning(text);
  }

  private expireWarning(deltaSeconds: number): void {
    if (this.warningTimer <= 0) {
      return;
    }
    this.warningTimer -= deltaSeconds;
    if (this.warningTimer <= 0) {
      this.hud.setWarning("");
    }
  }

  private onCollision = ({ a, b }: CollisionEvent): void => {
    const plane = this.f16;
    if (!plane || (a.entity !== plane && b.entity !== plane)) {
      return;
    }
    if (plane.speed < CONTACT_WARNING_MIN_SPEED) {
      return;
    }
    this.showWarning("CONTACT");
  };

  private setCamera(ctx: EngineContext, mode: CameraMode): void {
    const chasePossible = mode === "chase" && this.f16;
    if (chasePossible && this.f16) {
      this.chaseRig = new ChaseRig(this.f16.object3d, {
        distanceBehind: this.cameraOptions.distance,
        heightAbove: this.cameraOptions.distance * CHASE_HEIGHT_RATIO,
      });
      ctx.cameras.setRig(this.chaseRig);
    } else {
      this.chaseRig = undefined;
      ctx.cameras.setRig(new FreeFlyRig(ctx.input));
    }
    // the spectator camera claims the same WASD keys, so only one context is live
    ctx.input.useContexts(GLOBAL_CONTEXT, chasePossible ? FLIGHT_CONTEXT : SPECTATOR_CONTEXT);
    this.hud.setCrosshairVisible(!chasePossible);
  }

  private buildGui(ctx: EngineContext): void {
    if (this.f16) {
      const flightModel = this.f16.flightModel;
      const flight = this.gui.addFolder("Flight model");
      FLIGHT_TUNABLES.forEach(({ key, min, max }) => flight.add(flightModel, key, min, max));
      flight.open();
    }

    // always available: without the F16 the free camera is the only way to look around
    const camera = this.gui.addFolder("Camera");
    camera
      .add(this.cameraOptions, "mode", ["chase", "free"])
      .onChange((mode: CameraMode) => this.setCamera(ctx, mode));
    camera.add(this.cameraOptions, "distance", 8, 85).onChange((distance: number) => {
      if (this.chaseRig) {
        this.chaseRig.distanceBehind = distance;
        this.chaseRig.heightAbove = distance * CHASE_HEIGHT_RATIO;
      }
    });
    camera.open();
  }
}

/** Rows stacked upward from the deck, columns centered on the runway. */
function crateWallPositions(): THREE.Vector3[] {
  const { x, crateSize, columns, rows } = CRATE_WALL;
  return Array.from({ length: rows * columns }, (_unused, index) => {
    const row = Math.floor(index / columns);
    const column = index % columns;
    return new THREE.Vector3(
      x,
      DECK_TOP_Y + crateSize / 2 + row * crateSize,
      (column - (columns - 1) / 2) * crateSize
    );
  });
}
