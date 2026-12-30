import * as THREE from "three";
import { GUI } from "dat.gui";
import Game from "@/core/Game";
import EngineContext from "@/core/EngineContext";
import GameObject from "@/core/GameObject";
import ChaseRig from "@/core/systems/rigs/ChaseRig";
import FreeFlyRig from "@/core/systems/rigs/FreeFlyRig";
import type { CollisionEvent } from "@/core/events";
import { loadTypeface } from "@/ui/typeface";
import FlightHud from "@/game/flight/ui/FlightHud";
import CombatHud from "@/game/flight/ui/CombatHud";
import type { TargetCue } from "@/game/flight/ui/CombatHud";
import Cannon from "@/game/flight/combat/Cannon";
import Explosions from "@/game/flight/combat/Explosions";
import Mission from "@/game/flight/combat/Mission";
import TargetMarkers from "@/game/flight/combat/TargetMarkers";
import F16 from "./F16";
import Contrails from "./Contrails";
import FlightModel from "./FlightModel";
import Sky, { daylightFor } from "@/game/flight/environment/Sky";
import Lights from "@/game/flight/environment/Lights";
import type LocalDaylight from "@/game/flight/environment/LocalDaylight";
import Carrier from "@/game/flight/environment/Carrier";
import WaterSurface from "@/game/flight/environment/WaterSurface";
import WindTurbine from "@/game/flight/environment/WindTurbine";
import Clouds from "@/game/flight/environment/Clouds";
import Islets from "@/game/flight/environment/Islets";
import City from "@/game/flight/environment/City";
import Escort from "@/game/flight/environment/Escort";
import Crate from "@/game/flight/environment/Crate";
import {
  DECK_BOW_X,
  DECK_PORT_Z,
  DECK_STARBOARD_Z,
  DECK_STERN_X,
  DECK_TOP_Y,
  RUNWAY_HALF_WIDTH,
  WIRE_ZONE,
} from "./deckLayout";
import {
  FLIGHT_CONTEXT,
  GLOBAL_CONTEXT,
  INPUT_CONTEXTS,
  OVERLAY_LAYER,
  SPECTATOR_CONTEXT,
} from "./constants";
import { PLANET_CENTER, Ground, altitudeOf, groundsTogether, skywardAt } from "./planet";
import { EARTH_GRAVITY_MPS2, toKilometersPerHour } from "./units";

/** By chart x and z. */
const TURBINES: ReadonlyArray<readonly [number, number]> = [
  [-130, -243],
  [56, -299],
  [243, -252],
  [411, -336],
];

const ESCORTS = [
  { chartX: 620, chartZ: 330, headingDegrees: 90 },
  { chartX: -560, chartZ: -300, headingDegrees: 90 },
];

const CARGO = {
  /** Meters per side; a crate this size runs to a few hundred kilograms. */
  crateSize: 2.8,
  crateMass: 400,
  xs: [30, 33],
  zs: [-33.5, -30.6, -27.7],
  layers: 2,
  colors: [0x6b7a4a, 0xb08a4e, 0x5a6b7a],
};

/** The deck: the one place an airplane's shadow, or the island's, is ever looked at. */
const SHADOWED_GROUND = new THREE.Box3(
  new THREE.Vector3(DECK_STERN_X, DECK_TOP_Y, DECK_PORT_Z),
  new THREE.Vector3(DECK_BOW_X, DECK_TOP_Y, DECK_STARBOARD_Z)
);

const HOOK_LIVE_SECONDS_AFTER_FLIGHT = 4;
/** More than the settle after a respawn, which must not count as a flight. */
const FLIGHT_HEIGHT_ABOVE_DECK_METERS = 3;
const SLOWEST_TRAP_MPS = 20;

/** The airplane's origin is at its belly; this much lower and the belly is in the hillside. */
const BELLY_CLEARANCE_METERS = 0.5;

const WARNING_SECONDS = 1.5;
const ANNOUNCEMENT_SECONDS = 3;

/**
 * Lift, thrust and a 9 g pull together change the velocity by under 2 m/s in
 * one physics step. Several times that within a single step is an impact no
 * airframe survives.
 */
const FATAL_JOLT_MPS = 6;
const RESPAWN_DELAY_SECONDS = 3;
/** The fireball keeps a share of the airplane's speed, or it is left behind in an instant. */
const WRECKAGE_CARRIED_SHARE = 0.3;
const SPRAY_BELOW_METERS = 12;
/** The FLAPS lamp follows the surfaces, not the lever: lit once they are more than half way down. */
const FLAPS_LAMP_LIT_ABOVE = 0.5;
/**
 * The gear's rays hold the belly 0.9 m clear of whatever is under the wheels,
 * the sea included, so a gentle touchdown on the water never touches the hull.
 * An airplane this low anywhere but on a deck is in the sea.
 */
const DITCHED_BELOW_METERS = 2;
/** A target this far inside the picture's edge needs no pointer. */
const CUE_SCREEN_MARGIN = 0.9;

const CHASE_HEIGHT_RATIO = 0.3;
const GUI_WIDEST_LOCK_CONE_DEGREES = 12;
const SLOWEST_KEY_TRAVEL_SECONDS = 1;
const SCENE_EXPOSURE = 0.44;
/**
 * Depth precision is bought with the near plane: at one meter the sea and a
 * hull five kilometers off are still told apart, and nothing the chase camera
 * looks at is ever nearer than that.
 */
const CAMERA_NEAR = 1;
/** Past the far side of the planet from as high as the air goes. */
const CAMERA_FAR = 60000;
/** Thick enough to soften the sea's edge, thin enough that an island 5 km off is still plainly there. */
const HAZE_DENSITY_PER_METER = 0.00009;
const LONGEST_DAY_MINUTES = 60;
/** At full brightness a vapor trail by moonlight is a pair of searchlight beams. */
const TRAIL_BRIGHTNESS_BY_NIGHT = 0.12;

/** Numeric FlightModel fields, so a typo in the GUI table fails to compile. */
type FlightModelTunable = {
  [K in keyof FlightModel]: FlightModel[K] extends number ? K : never;
}[keyof FlightModel];

const FLIGHT_TUNABLES: ReadonlyArray<{ key: FlightModelTunable; min: number; max: number }> = [
  { key: "maxThrust", min: 0, max: 300000 },
  { key: "liftSlope", min: 0, max: 300 },
  { key: "subsonicDragCoefficient", min: 0, max: 3 },
  { key: "topSpeedDragCoefficient", min: 0, max: 3 },
  { key: "crossDragCoefficient", min: 0, max: 150 },
  { key: "limiterAoaDegrees", min: 5, max: 40 },
  { key: "limiterOffAoaDegrees", min: 25, max: 110 },
  { key: "computerStiffening", min: 0, max: 8 },
  { key: "computerSettlingSeconds", min: 0, max: 2 },
  { key: "rollTorque", min: 0, max: 4000000 },
  { key: "yawTorque", min: 0, max: 800000 },
  { key: "fullAuthoritySpeed", min: 10, max: 200 },
  { key: "weathervaneTorque", min: 0, max: 40000 },
  { key: "maxLoadFactor", min: 1, max: 12 },
  { key: "maxNegativeLoadFactor", min: 1, max: 12 },
  { key: "throttleChangePerSecond", min: 0, max: 1 },
  { key: "throttleDecayPerSecond", min: 0, max: 1 },
];

type CameraMode = "chase" | "free";

export default class FlightGame implements Game {
  private readonly gui = new GUI();
  private readonly hud = new FlightHud();
  private readonly combatHud = new CombatHud();
  private readonly cameraOptions: { mode: CameraMode; distance: number } = {
    mode: "chase",
    distance: 19,
  };

  private f16?: F16;
  private water?: WaterSurface;
  private lights?: Lights;
  private cannon?: Cannon;
  private sky?: Sky;
  private readonly grounds: Ground[] = [];
  private readonly ground = groundsTogether(this.grounds);
  private explosions?: Explosions;
  private mission?: Mission;
  private contrails?: Contrails;
  private chaseRig?: ChaseRig;
  private offCollision?: () => void;
  private warningTimer = 0;
  private lastThrottlePercent?: number;
  private ditched = false;
  private respawnCountdown = 0;
  private secondsSinceFlight = Infinity;
  private readonly rollVelocity = new THREE.Vector3();
  private readonly wreckageVelocity = new THREE.Vector3();
  private readonly inCameraSpace = new THREE.Vector3();
  private readonly onScreen = new THREE.Vector3();

  public async load(ctx: EngineContext): Promise<void> {
    ctx.renderer.setToneMapping(THREE.ACESFilmicToneMapping, SCENE_EXPOSURE);
    ctx.cameras.setClipPlanes(CAMERA_NEAR, CAMERA_FAR);
    ctx.cameras.camera.layers.enable(OVERLAY_LAYER);
    ctx.physics.setCentralGravity(PLANET_CENTER, EARTH_GRAVITY_MPS2);

    Object.entries(INPUT_CONTEXTS).forEach(([name, bindings]) =>
      ctx.input.defineContext(name, bindings)
    );

    // spawned first: its sun drives the light, the shadows and the water's glare
    const [sky] = await Promise.all([
      ctx.world.spawn(
        new Sky(ctx.world.scene, ctx.cameras.camera, SCENE_EXPOSURE, HAZE_DENSITY_PER_METER)
      ),
      loadTypeface(),
    ]);
    this.sky = sky;
    const lights = await this.spawnEssentials(ctx, sky);
    await this.spawnScenery(ctx, lights.localDaylight);
    await this.spawnCombat(ctx);

    this.setCamera(ctx, this.cameraOptions.mode);
    this.buildGui(ctx);
    this.precompileWithAndWithoutShadows(ctx);
    this.offCollision = ctx.events.on("collision", this.onCollision);
  }

  public update(deltaSeconds: number, ctx: EngineContext): void {
    if (ctx.input.wasPressed("respawn")) {
      this.respawn();
    }
    if (this.cannon) {
      this.cannon.isTriggerHeld = ctx.input.isDown("fireCannon");
    }
    this.mission?.update(deltaSeconds);
    this.keepThePictureUpright();
    this.dimTheTrailsByNight();
    this.watchForCrash(deltaSeconds);
    this.watchForTrap(deltaSeconds);
    this.announceMissionNews();
    this.updateInstruments();
    this.updateCombatReadouts(ctx);
    this.expireWarning(deltaSeconds);
  }

  public dispose(ctx: EngineContext): void {
    this.offCollision?.();
    this.mission?.dispose();
    this.gui.destroy();
    this.hud.dispose();
    this.combatHud.dispose();
    ctx.cameras.camera.layers.disable(OVERLAY_LAYER);
    ctx.cameras.setRig(undefined);
  }

  /**
   * The sun stops casting shadows once the airplane has left the deck behind,
   * and every lit shader is built differently for that. Built now, the switch
   * costs nothing; left to the frame it happens on, it freezes the climb-out.
   */
  private precompileWithAndWithoutShadows(ctx: EngineContext): void {
    const lights = this.lights;
    if (!lights) {
      return;
    }
    [false, true].forEach((castsShadows) => {
      lights.castsShadows = castsShadows;
      ctx.renderer.precompile(ctx.world.scene, ctx.cameras.camera);
    });
  }

  /** Without these the world is not flyable, so a failure aborts the load. */
  private async spawnEssentials(ctx: EngineContext, sky: Sky): Promise<Lights> {
    const [f16, water, lights] = await Promise.all([
      ctx.world.spawn(new F16(ctx.physics, ctx.assets, ctx.input, ctx.audio)),
      ctx.world.spawn(
        new WaterSurface(ctx.assets, ctx.physics, ctx.cameras.camera, sky.sunDirection)
      ),
      ctx.world.spawn(new Lights(sky, SHADOWED_GROUND)),
      ctx.world.spawn(new Carrier(ctx.physics)),
    ]);
    this.f16 = f16;
    this.water = water;
    this.lights = lights;
    lights.follow(f16.object3d);
    return lights;
  }

  private async spawnCombat(ctx: EngineContext): Promise<void> {
    if (!this.f16) {
      return;
    }
    const [explosions, cannon, markers] = await Promise.all([
      ctx.world.spawn(new Explosions()),
      ctx.world.spawn(new Cannon(ctx.physics, ctx.cameras, ctx.audio, this.f16)),
      ctx.world.spawn(new TargetMarkers(ctx.cameras)),
    ]);
    this.explosions = explosions;
    this.cannon = cannon;
    cannon.terrain = this.ground;
    this.mission = new Mission(ctx.world, this.f16, cannon, explosions, markers);
    await this.mission.start();
  }

  /** Decoration: losing one prop costs a prop, not the session. */
  private async spawnScenery(ctx: EngineContext, daylight: LocalDaylight): Promise<void> {
    const props: Promise<GameObject>[] = [
      ctx.world.spawn(new Clouds(daylight, ctx.cameras.camera)),
      ctx.world.spawn(new Islets(daylight, ctx.cameras.camera)).then((islets) => {
        this.grounds.push(islets);
        return islets;
      }),
      ctx.world.spawn(new City(daylight, ctx.cameras.camera)).then((city) => {
        this.grounds.push(city);
        return city;
      }),
      ...ESCORTS.map(({ chartX, chartZ, headingDegrees }) =>
        ctx.world.spawn(new Escort(ctx.physics, chartX, chartZ, headingDegrees))
      ),
      ...cargoPositions().map((position, index) =>
        ctx.world.spawn(
          new Crate(
            ctx.physics,
            position,
            CARGO.crateSize,
            CARGO.crateMass,
            CARGO.colors[index % CARGO.colors.length]
          )
        )
      ),
      ...TURBINES.map(([chartX, chartZ]) =>
        ctx.world.spawn(new WindTurbine(ctx.physics, chartX, chartZ))
      ),
    ];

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
    this.hud.setSpeed(toKilometersPerHour(this.f16.speed));
  }

  private updateCombatReadouts(ctx: EngineContext): void {
    const plane = this.f16;
    const mission = this.mission;
    if (!plane || !mission) {
      return;
    }
    this.combatHud.setMission({
      waveNumber: mission.waveNumber,
      waveCount: mission.waveCount,
      objective: objectiveOf(mission),
      targetsLeft: mission.targetsLeft,
      targetsInWave: mission.targetsInWave,
      score: mission.score,
      elapsedSeconds: mission.elapsedSeconds,
    });
    this.combatHud.setSystems({
      gearDown: plane.isGearDown,
      gearInTransit: plane.gearDeployment > 0 && plane.gearDeployment < 1,
      flapsDown: plane.flightModel.flapSetting > FLAPS_LAMP_LIT_ABOVE,
      brakesOn: ctx.input.isDown("wheelBrakes"),
      roundsLeft: this.cannon?.rounds ?? 0,
      lockedOn: this.cannon?.lockedTarget !== undefined,
    });
    this.combatHud.setStick(plane.pilot.roll, plane.pilot.pitch, plane.pilot.isGripped);
    this.combatHud.setHintsVisible(plane.hasWeightOnWheels || !mission.hasTakenOff);
    this.combatHud.setTargetCue(this.cueTowardNearestTarget(ctx, plane, mission));
  }

  /**
   * Read through the camera as the last frame left it. A frame's lag is fine
   * for a pointer at the edge of the screen, where it is not for a mark that
   * has to sit on the target itself.
   */
  private cueTowardNearestTarget(
    ctx: EngineContext,
    plane: F16,
    mission: Mission
  ): TargetCue | undefined {
    const target = this.chaseRig && mission.nearestTargetTo(plane.object3d.position);
    if (!target || plane.isWrecked) {
      return undefined;
    }
    const camera = ctx.cameras.camera;
    this.inCameraSpace.copy(target.hitCenter).applyMatrix4(camera.matrixWorldInverse);
    this.onScreen.copy(target.hitCenter).project(camera);
    const inFront = this.inCameraSpace.z < 0;
    const inPicture =
      inFront &&
      Math.abs(this.onScreen.x) < CUE_SCREEN_MARGIN &&
      Math.abs(this.onScreen.y) < CUE_SCREEN_MARGIN;
    if (inPicture) {
      return undefined;
    }
    return {
      label: target.kind.label,
      towardX: this.inCameraSpace.x,
      towardY: this.inCameraSpace.y,
      distanceMeters: target.hitCenter.distanceTo(plane.object3d.position),
    };
  }

  private announceMissionNews(): void {
    const news = this.mission?.takeAnnouncement();
    if (news) {
      this.showWarning(news, ANNOUNCEMENT_SECONDS);
    }
  }

  private watchForCrash(deltaSeconds: number): void {
    const plane = this.f16;
    if (!plane) {
      return;
    }
    if (plane.isWrecked) {
      this.respawnCountdown -= deltaSeconds;
      if (this.respawnCountdown <= 0) {
        this.respawn();
      }
      return;
    }
    const rammed = this.mission?.takeRamming() ?? false;
    const struck = plane.takeHardestJolt() > FATAL_JOLT_MPS;
    const flewIntoGround =
      this.ground.clearanceAt(plane.object3d.position) < BELLY_CLEARANCE_METERS;
    const inTheSea = this.ditched || plane.altitude < DITCHED_BELOW_METERS;
    if (rammed || struck || flewIntoGround || inTheSea) {
      this.crash(plane);
    }
    this.ditched = false;
  }

  private dimTheTrailsByNight(): void {
    if (this.contrails && this.sky && this.f16) {
      const daylight = daylightFor(this.sky.sunHeightAt(this.f16.object3d.position));
      this.contrails.brightness = THREE.MathUtils.lerp(TRAIL_BRIGHTNESS_BY_NIGHT, 1, daylight);
    }
  }

  private keepThePictureUpright(): void {
    if (this.chaseRig && this.f16) {
      skywardAt(this.f16.object3d.position, this.chaseRig.up);
    }
  }

  /** A landing rolls into the wires; a takeoff run only rolls over them. */
  private watchForTrap(deltaSeconds: number): void {
    const plane = this.f16;
    if (!plane || plane.isWrecked) {
      return;
    }
    const { x, y, z } = plane.object3d.position;
    const flying = !plane.hasWeightOnWheels && y > DECK_TOP_Y + FLIGHT_HEIGHT_ABOVE_DECK_METERS;
    this.secondsSinceFlight = flying ? 0 : this.secondsSinceFlight + deltaSeconds;

    const overTheWires =
      x > WIRE_ZONE.sternX && x < WIRE_ZONE.bowX && Math.abs(z) < RUNWAY_HALF_WIDTH;
    const landing =
      plane.hasWeightOnWheels &&
      plane.isGearDown &&
      this.secondsSinceFlight < HOOK_LIVE_SECONDS_AFTER_FLIGHT &&
      plane.getVelocity(this.rollVelocity).x > SLOWEST_TRAP_MPS;
    if (overTheWires && landing && !plane.isOnTheWire) {
      plane.catchWire();
      this.mission?.creditLanding();
      // one trap per flight
      this.secondsSinceFlight = Infinity;
    }
  }

  private crash(plane: F16): void {
    const site = plane.object3d.position;
    plane.getVelocity(this.wreckageVelocity).multiplyScalar(WRECKAGE_CARRIED_SHARE);
    this.explosions?.burst("crash", site, this.wreckageVelocity);
    if (altitudeOf(site) < SPRAY_BELOW_METERS) {
      this.explosions?.burst("splash", site);
    }
    plane.wreck();
    this.mission?.penalizeCrash();
    this.respawnCountdown = RESPAWN_DELAY_SECONDS;
    this.showWarning("AIRCRAFT LOST", RESPAWN_DELAY_SECONDS);
  }

  private respawn(): void {
    this.f16?.respawn();
    // the old trail would otherwise stretch from the crash site to the deck
    this.contrails?.clear();
    this.ditched = false;
    this.secondsSinceFlight = Infinity;
    this.cannon?.rearm();
    if (this.mission?.currentPhase === "complete") {
      void this.mission.restart();
    } else {
      this.showWarning("READY ON DECK");
    }
  }

  private showWarning(text: string, seconds = WARNING_SECONDS): void {
    this.warningTimer = seconds;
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
    if (!plane || !this.water || (a.entity !== plane && b.entity !== plane)) {
      return;
    }
    // an airplane does not float, however gently it is set down
    this.ditched ||= a.entity === this.water || b.entity === this.water;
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
    if (this.cannon) {
      this.cannon.isSightShown = Boolean(chasePossible);
    }
  }

  private buildGui(ctx: EngineContext): void {
    if (this.f16) {
      const flightModel = this.f16.flightModel;
      const flight = this.gui.addFolder("Flight model");
      FLIGHT_TUNABLES.forEach(({ key, min, max }) => flight.add(flightModel, key, min, max));
    }

    if (this.f16) {
      const stick = this.gui.addFolder("Keys on the stick");
      stick.add(this.f16.pilot, "keySecondsToStop", 0, SLOWEST_KEY_TRAVEL_SECONDS);
      stick.add(this.f16.pilot, "keySecondsToCenter", 0, SLOWEST_KEY_TRAVEL_SECONDS);
    }
    if (this.cannon) {
      this.gui.addFolder("Fire control").add(this.cannon, "lockConeDegrees", 0, GUI_WIDEST_LOCK_CONE_DEGREES);
    }

    if (this.sky) {
      const day = this.gui.addFolder("Day");
      day.add(this.sky, "dayMinutes", 0, LONGEST_DAY_MINUTES);
      day.add(this.sky, "hourAngleDegrees", 0, 360).listen();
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
    this.gui.close();
  }
}

function cargoPositions(): THREE.Vector3[] {
  const { crateSize, xs, zs, layers } = CARGO;
  return Array.from({ length: layers }, (_unused, layer) =>
    xs.flatMap((x) =>
      zs.map((z) => new THREE.Vector3(x, DECK_TOP_Y + crateSize * (layer + 0.5), z))
    )
  ).flat();
}

function objectiveOf(mission: Mission): string {
  if (mission.currentPhase === "complete") {
    return "MISSION COMPLETE - R TO FLY AGAIN";
  }
  return mission.hasTakenOff ? mission.waveName : "TAKE OFF";
}
