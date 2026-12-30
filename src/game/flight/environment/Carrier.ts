import * as THREE from "three";
import LowPolyObject from "@/core/lowpoly/LowPolyObject";
import type PhysicsSystem from "@/core/systems/PhysicsSystem";
import {
  DECK_BOW_X,
  DECK_CORNERS_X,
  DECK_STERN_X,
  DECK_THICKNESS,
  DECK_TOP_Y,
  HULL,
  RUNWAY_HALF_WIDTH,
  portEdgeAt,
  starboardEdgeAt,
} from "@/game/flight/deckLayout";
import { TYPEFACE_STACK } from "@/ui/typeface";
import {
  buildDeckSurfaceGeometry,
  buildHullGeometry,
} from "@/game/flight/environment/carrier/hullGeometry";
import createDeckTexture from "./deckTexture";
import {
  BEACON_PARTS,
  DECK_FITTINGS,
  HULL_NUMBER,
  ISLAND_CENTER_X,
  ISLAND_CENTER_Z,
  ISLAND_PARTS,
  PARKED_JETS,
  PARKED_JET_BOUNDS,
  PARKED_JET_PARTS,
  RADARS,
} from "@/game/flight/environment/carrier/carrierParts";

/**
 * The deck's collider is a row of boxes across the ship. Wherever an edge runs
 * diagonally a box is cut each time the edge has moved this far, so the solid
 * deck and the painted one never differ by more than half of it.
 */
const DECK_EDGE_STEP_METERS = 1.5;
/** Forward of this the hull has narrowed to its stem and is left out of the collider. */
const HULL_COLLIDER_BOW_X = 140;

const LIGHT_HEIGHT = 0.19;
const EDGE_LAMP_METERS = 0.7;
const CENTERLINE_LAMP_METERS = 1;
const LAMP_TEXTURE_PIXELS = 32;
const HULL_NUMBER_PIXELS_PER_METER = 32;
const EDGE_LIGHT_SPACING = 8.4;
const EDGE_LIGHT_END_INSET = 5.6;
const CENTERLINE_LIGHT_SPACING = 5.6;
const CENTERLINE_MARGIN = 11.2;
/** Meters per second, toward the bow. */
const CHASE_SPEED = 131;
const CHASE_TAIL_LENGTH = 65;
const LIGHT_IDLE_BRIGHTNESS = 0.18;

const BEACON_BLINK_PERIOD_SECONDS = 1.6;

interface SpinningRadar {
  pivot: THREE.Object3D;
  radiansPerSecond: number;
}

export default class Carrier extends LowPolyObject {
  private chasePhase = 0;
  private blinkPhase = 0;
  private centerlineColors?: THREE.Float32BufferAttribute;
  /** Light positions pre-offset into wave-run coordinates (0..runLength). */
  private centerlineWavePositions: number[] = [];
  private readonly radars: SpinningRadar[] = [];
  private beacon?: THREE.Object3D;
  private colliderShape?: THREE.BoxGeometry;
  private lampTexture?: THREE.CanvasTexture;

  constructor(private readonly physics: PhysicsSystem) {
    super();
  }

  public init(): void {
    const island = this.buildIsland();
    this.object3d.add(
      this.buildHull(),
      this.buildFlightDeck(),
      island.root,
      this.assemble(DECK_FITTINGS).root,
      this.scatter(PARKED_JET_PARTS, PARKED_JETS),
      this.buildEdgeLights(),
      this.buildCenterlineLights()
    );

    const colliders = [
      ...this.buildDeckColliders(),
      this.buildHullCollider(),
      ...this.buildParkedJetColliders(),
    ];
    this.object3d.add(...colliders);
    if (island.solid) {
      colliders.push(island.solid);
    }
    this.trackBody(
      this.physics,
      this.physics.createCompoundBoxBody(this.object3d, colliders, { friction: 1, entity: this })
    );
  }

  public update(deltaSeconds: number): void {
    this.radars.forEach(({ pivot, radiansPerSecond }) => {
      pivot.rotation.y += radiansPerSecond * deltaSeconds;
    });
    this.blinkBeacon(deltaSeconds);
    this.advanceCenterlineWave(deltaSeconds);
  }

  private buildHull(): THREE.Mesh {
    const hull = new THREE.Mesh(this.trackGeometry(buildHullGeometry()), this.paint);
    this.enableShadows(hull);
    return hull;
  }

  private buildFlightDeck(): THREE.Mesh {
    const deck = new THREE.Mesh(
      this.trackGeometry(buildDeckSurfaceGeometry()),
      this.track(new THREE.MeshLambertMaterial({ map: this.trackTexture(createDeckTexture()) }))
    );
    deck.receiveShadow = true;
    return deck;
  }

  private buildIsland(): { root: THREE.Object3D; solid?: THREE.Mesh } {
    const island = this.assemble(ISLAND_PARTS);
    island.root.position.set(ISLAND_CENTER_X, DECK_TOP_Y, ISLAND_CENTER_Z);

    this.beacon = this.assemble(BEACON_PARTS, { castsShadows: false }).root;
    island.root.add(this.beacon);

    island.root.add(...this.buildHullNumbers());

    RADARS.forEach(({ at, parts, turnsPerMinute }) => {
      const pivot = this.assemble(parts).root;
      pivot.position.set(...at);
      island.root.add(pivot);
      this.radars.push({ pivot, radiansPerSecond: (turnsPerMinute * Math.PI * 2) / 60 });
    });
    return island;
  }

  private buildHullNumbers(): THREE.Mesh[] {
    const { widthMeters, heightMeters, x, y, outboardZ } = HULL_NUMBER;
    const texture = this.trackTexture(new THREE.CanvasTexture(paintHullNumber()));
    texture.colorSpace = THREE.SRGBColorSpace;
    const shape = this.trackGeometry(new THREE.PlaneGeometry(widthMeters, heightMeters));
    const material = this.track(new THREE.MeshLambertMaterial({ map: texture, transparent: true }));

    // a plane faces +z as built; the port one is turned about to face the runway
    return [1, -1].map((side) => {
      const number = new THREE.Mesh(shape, material);
      number.position.set(x, y, side * outboardZ);
      number.rotation.y = side === 1 ? 0 : Math.PI;
      return number;
    });
  }

  /** Invisible boxes, measured by the physics system and never drawn. */
  private colliderBox(width: number, height: number, depth: number): THREE.Mesh {
    this.colliderShape ??= this.trackGeometry(new THREE.BoxGeometry(1, 1, 1));
    const collider = new THREE.Mesh(this.colliderShape);
    collider.scale.set(width, height, depth);
    collider.visible = false;
    return collider;
  }

  private buildDeckColliders(): THREE.Mesh[] {
    return deckStrips().map(({ fromX, toX }) => {
      const middleX = (fromX + toX) / 2;
      const portZ = portEdgeAt(middleX);
      const starboardZ = starboardEdgeAt(middleX);
      const strip = this.colliderBox(toX - fromX, DECK_THICKNESS, starboardZ - portZ);
      strip.position.set(middleX, DECK_TOP_Y - DECK_THICKNESS / 2, (portZ + starboardZ) / 2);
      return strip;
    });
  }

  private buildHullCollider(): THREE.Mesh {
    const height = DECK_TOP_Y - DECK_THICKNESS + HULL.draft;
    const hull = this.colliderBox(HULL_COLLIDER_BOW_X - DECK_STERN_X, height, HULL.halfBeam * 2);
    hull.position.set(
      (HULL_COLLIDER_BOW_X + DECK_STERN_X) / 2,
      DECK_TOP_Y - DECK_THICKNESS - height / 2,
      0
    );
    return hull;
  }

  private buildParkedJetColliders(): THREE.Mesh[] {
    const { width, height, length } = PARKED_JET_BOUNDS;
    return PARKED_JETS.map(({ x, z, turnDegrees = 0 }) => {
      const jet = this.colliderBox(width, height, length);
      jet.position.set(x, DECK_TOP_Y + height / 2, z);
      jet.rotation.y = THREE.MathUtils.degToRad(turnDegrees);
      return jet;
    });
  }

  private buildEdgeLights(): THREE.Points {
    const positions: number[] = [];
    const y = DECK_TOP_Y + LIGHT_HEIGHT;
    const bowX = DECK_BOW_X - EDGE_LIGHT_END_INSET;

    for (let x = DECK_STERN_X + EDGE_LIGHT_END_INSET; x <= bowX; x += EDGE_LIGHT_SPACING) {
      positions.push(x, y, -RUNWAY_HALF_WIDTH, x, y, RUNWAY_HALF_WIDTH);
    }

    const geometry = this.trackGeometry(new THREE.BufferGeometry());
    geometry.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
    return new THREE.Points(
      geometry,
      this.track(
        new THREE.PointsMaterial({
          color: 0xffe9a8,
          map: this.lampGlow(),
          size: EDGE_LAMP_METERS,
          sizeAttenuation: true,
          transparent: true,
          depthWrite: false,
          toneMapped: false,
        })
      )
    );
  }

  private buildCenterlineLights(): THREE.Points {
    const positions: number[] = [];
    const colors: number[] = [];
    this.centerlineWavePositions = [];
    const y = DECK_TOP_Y + LIGHT_HEIGHT;

    for (
      let x = DECK_STERN_X + CENTERLINE_MARGIN;
      x <= DECK_BOW_X - CENTERLINE_MARGIN;
      x += CENTERLINE_LIGHT_SPACING
    ) {
      this.centerlineWavePositions.push(x - DECK_STERN_X - CENTERLINE_MARGIN);
      positions.push(x, y, 0);
      colors.push(LIGHT_IDLE_BRIGHTNESS, LIGHT_IDLE_BRIGHTNESS, LIGHT_IDLE_BRIGHTNESS);
    }

    const geometry = this.trackGeometry(new THREE.BufferGeometry());
    geometry.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
    this.centerlineColors = new THREE.Float32BufferAttribute(colors, 3);
    geometry.setAttribute("color", this.centerlineColors);
    return new THREE.Points(
      geometry,
      this.track(
        new THREE.PointsMaterial({
          vertexColors: true,
          map: this.lampGlow(),
          size: CENTERLINE_LAMP_METERS,
          sizeAttenuation: true,
          transparent: true,
          depthWrite: false,
          toneMapped: false,
        })
      )
    );
  }

  private lampGlow(): THREE.CanvasTexture {
    this.lampTexture ??= this.trackTexture(new THREE.CanvasTexture(paintLampGlow()));
    return this.lampTexture;
  }

  private blinkBeacon(deltaSeconds: number): void {
    this.blinkPhase = (this.blinkPhase + deltaSeconds) % BEACON_BLINK_PERIOD_SECONDS;
    if (this.beacon) {
      this.beacon.visible = this.blinkPhase < BEACON_BLINK_PERIOD_SECONDS / 2;
    }
  }

  private advanceCenterlineWave(deltaSeconds: number): void {
    const colors = this.centerlineColors;
    if (!colors) {
      return;
    }
    const runLength = DECK_BOW_X - DECK_STERN_X - CENTERLINE_MARGIN * 2;
    this.chasePhase = (this.chasePhase + CHASE_SPEED * deltaSeconds) % runLength;

    this.centerlineWavePositions.forEach((lightPosition, index) => {
      const distanceBehindWave = THREE.MathUtils.euclideanModulo(
        this.chasePhase - lightPosition,
        runLength
      );
      const brightness =
        distanceBehindWave < CHASE_TAIL_LENGTH
          ? Math.max(LIGHT_IDLE_BRIGHTNESS, 1 - distanceBehindWave / CHASE_TAIL_LENGTH)
          : LIGHT_IDLE_BRIGHTNESS;
      colors.setXYZ(index, brightness, brightness * 0.85, brightness * 0.45);
    });
    colors.needsUpdate = true;
  }
}

interface DeckStrip {
  fromX: number;
  toX: number;
}

function deckStrips(): DeckStrip[] {
  return DECK_CORNERS_X.flatMap((fromX, index) => {
    const toX = DECK_CORNERS_X[index + 1];
    if (toX === undefined) {
      return [];
    }
    const edgeTravel = Math.max(
      Math.abs(portEdgeAt(toX) - portEdgeAt(fromX)),
      Math.abs(starboardEdgeAt(toX) - starboardEdgeAt(fromX))
    );
    const pieces = Math.max(1, Math.ceil(edgeTravel / DECK_EDGE_STEP_METERS));
    const pieceLength = (toX - fromX) / pieces;
    return Array.from({ length: pieces }, (_unused, piece) => ({
      fromX: fromX + piece * pieceLength,
      toX: fromX + (piece + 1) * pieceLength,
    }));
  });
}

function paintHullNumber(): HTMLCanvasElement {
  const canvas = document.createElement("canvas");
  canvas.width = HULL_NUMBER.widthMeters * HULL_NUMBER_PIXELS_PER_METER;
  canvas.height = HULL_NUMBER.heightMeters * HULL_NUMBER_PIXELS_PER_METER;
  const context = canvas.getContext("2d");
  if (context) {
    context.fillStyle = "#e9ebe6";
    context.font = `800 ${canvas.height}px ${TYPEFACE_STACK}`;
    context.textAlign = "center";
    context.textBaseline = "middle";
    context.fillText(HULL_NUMBER.text, canvas.width / 2, canvas.height * 0.54);
  }
  return canvas;
}

function paintLampGlow(): HTMLCanvasElement {
  const canvas = document.createElement("canvas");
  canvas.width = LAMP_TEXTURE_PIXELS;
  canvas.height = LAMP_TEXTURE_PIXELS;
  const context = canvas.getContext("2d");
  if (context) {
    const middle = LAMP_TEXTURE_PIXELS / 2;
    const glow = context.createRadialGradient(middle, middle, 0, middle, middle, middle);
    glow.addColorStop(0, "rgba(255, 255, 255, 1)");
    glow.addColorStop(0.45, "rgba(255, 255, 255, 0.9)");
    glow.addColorStop(1, "rgba(255, 255, 255, 0)");
    context.fillStyle = glow;
    context.fillRect(0, 0, LAMP_TEXTURE_PIXELS, LAMP_TEXTURE_PIXELS);
  }
  return canvas;
}
