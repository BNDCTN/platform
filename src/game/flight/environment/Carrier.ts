import * as THREE from "three";
import GameObject from "@/core/GameObject";
import carrierModelUrl from "@/assets/models/carrier.fbx";
import createDeckTexture from "./deckTexture";
import {
  CARRIER_POSITION,
  CARRIER_SCALE,
  DECK_CENTER_Z,
  DECK_LENGTH,
  DECK_TOP_Y,
  DECK_WIDTH,
} from "../deckLayout";
import type AssetSystem from "@/core/systems/AssetSystem";
import type PhysicsSystem from "@/core/systems/PhysicsSystem";

/** Mesh names as authored in carrier.fbx. */
const MESH = {
  hull: "Box001",
  island: "Object001",
  mast: "Cylinder001",
  radarBars: ["Cylinder003", "Cylinder004"],
};

/**
 * A lift alone cannot separate the overlay from the deck face it covers: at
 * kilometre distances the depth buffer has far less than a unit of precision,
 * so the polygon offset below does the real work.
 */
const DECK_OVERLAY_LIFT = 0.28;
const LIGHT_HEIGHT = 0.19;

const EDGE_LIGHT_SPACING = 8.4;
const EDGE_LIGHT_INSET = 1.1;
const EDGE_LIGHT_STERN_INSET = 5.6;
const CENTERLINE_LIGHT_SPACING = 5.6;
const CENTERLINE_MARGIN = 11.2;
/** How fast the light wave travels toward the bow, world units per second. */
const CHASE_SPEED = 131;
const CHASE_TAIL_LENGTH = 65;
const LIGHT_IDLE_BRIGHTNESS = 0.18;

const BEACON_BLINK_PERIOD_SECONDS = 1.6;
const BEACON_RANGE_METRES = 17;
// point lights fall off with the inverse square of distance, so the intensity
// that carries this far is much larger than the range in metres suggests
const BEACON_LIT_INTENSITY = 40;
const RADAR_SPIN_RADIANS_PER_SECOND = 0.9;

export default class Carrier extends GameObject {
  private chasePhase = 0;
  private blinkPhase = 0;
  private centerlineColors?: THREE.Float32BufferAttribute;
  /** Light positions pre-offset into wave-run coordinates (0..runLength). */
  private centerlineWavePositions: number[] = [];
  private readonly radarPivots: THREE.Group[] = [];
  private beaconMaterial?: THREE.PointsMaterial;
  private beaconLight?: THREE.PointLight;

  constructor(
    private readonly assets: AssetSystem,
    private readonly physics: PhysicsSystem
  ) {
    super();
  }

  public async init(): Promise<void> {
    const ship = await this.assets.instantiateModel(carrierModelUrl);
    this.paint(ship);
    ship.rotation.y = -Math.PI / 2;
    ship.scale.setScalar(CARRIER_SCALE);
    ship.position.set(CARRIER_POSITION.x, CARRIER_POSITION.y, CARRIER_POSITION.z);
    this.object3d.add(ship);
    this.object3d.updateMatrixWorld(true);

    this.addFlightDeck();
    this.addEdgeLights();
    this.addCenterlineLights();
    this.addBeacon(ship);
    this.collectRadarPivots(ship);

    // hull and island only: boxing the rigging too would wall off the sky
    // above the visible superstructure
    const solidParts = [MESH.hull, MESH.island].map((name) => {
      const part = ship.getObjectByName(name);
      if (!part) {
        throw new Error(`carrier.fbx is missing mesh "${name}" - the deck would not be solid`);
      }
      return part;
    });

    this.trackBody(
      this.physics,
      this.physics.createCompoundBoxBody(this.object3d, solidParts, {
        friction: 1,
        entity: this,
      })
    );
  }

  public update(deltaSeconds: number): void {
    this.spinRadars(deltaSeconds);
    this.blinkBeacon(deltaSeconds);
    this.advanceCenterlineWave(deltaSeconds);
  }

  /** The model ships without textures, so every part is coloured by role. */
  private paint(ship: THREE.Object3D): void {
    const hullMaterial = this.track(
      new THREE.MeshPhongMaterial({ color: 0x3f464d, shininess: 8 })
    );
    const superstructureMaterial = this.track(
      new THREE.MeshPhongMaterial({ color: 0x6a7278, shininess: 12 })
    );
    const riggingMaterial = this.track(
      new THREE.MeshPhongMaterial({ color: 0x8b9299, shininess: 20 })
    );

    const replaced = new Set<THREE.Material>();
    ship.traverse((child) => {
      const mesh = child as THREE.Mesh;
      if (!mesh.isMesh) {
        return;
      }
      const original = mesh.material;
      (Array.isArray(original) ? original : [original]).forEach((m) => replaced.add(m));

      if (mesh.name === MESH.hull) {
        mesh.material = hullMaterial;
      } else if (mesh.name === MESH.island) {
        mesh.material = superstructureMaterial;
      } else {
        mesh.material = riggingMaterial;
      }
      this.enableShadows(mesh);
    });
    // the loader's own materials are ours to release once nothing references them
    replaced.forEach((material) => material.dispose());
  }

  /** Painted deck surface laid over the model's bare deck face. */
  private addFlightDeck(): void {
    const deck = new THREE.Mesh(
      this.trackGeometry(new THREE.PlaneGeometry(DECK_LENGTH, DECK_WIDTH)),
      this.track(
        new THREE.MeshPhongMaterial({
          map: this.trackTexture(createDeckTexture()),
          shininess: 4,
          polygonOffset: true,
          polygonOffsetFactor: -2,
          polygonOffsetUnits: -4,
        })
      )
    );
    deck.rotation.x = -Math.PI / 2;
    deck.position.set(0, DECK_TOP_Y + DECK_OVERLAY_LIFT, DECK_CENTER_Z);
    deck.receiveShadow = true;
    this.object3d.add(deck);
  }

  private addEdgeLights(): void {
    const positions: number[] = [];
    const y = DECK_TOP_Y + LIGHT_HEIGHT;
    const portEdgeZ = DECK_CENTER_Z - DECK_WIDTH / 2 + EDGE_LIGHT_INSET;
    const starboardEdgeZ = DECK_CENTER_Z + DECK_WIDTH / 2 - EDGE_LIGHT_INSET;
    const bowX = DECK_LENGTH / 2 - EDGE_LIGHT_INSET;

    for (let x = -DECK_LENGTH / 2 + EDGE_LIGHT_STERN_INSET; x <= bowX; x += EDGE_LIGHT_SPACING) {
      positions.push(x, y, portEdgeZ);
      positions.push(x, y, starboardEdgeZ);
    }
    for (let z = portEdgeZ; z <= starboardEdgeZ; z += EDGE_LIGHT_SPACING / 2) {
      positions.push(bowX, y, z);
    }

    const geometry = this.trackGeometry(new THREE.BufferGeometry());
    geometry.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
    this.object3d.add(
      new THREE.Points(
        geometry,
        this.track(
          new THREE.PointsMaterial({
            color: 0xffe9a8,
            size: 0.85,
            sizeAttenuation: true,
            transparent: true,
            opacity: 0.95,
            depthWrite: false,
          })
        )
      )
    );
  }

  /** Centerline strobes: a light wave runs toward the bow, marking the takeoff direction. */
  private addCenterlineLights(): void {
    const positions: number[] = [];
    const colors: number[] = [];
    this.centerlineWavePositions = [];
    const y = DECK_TOP_Y + LIGHT_HEIGHT;

    for (
      let x = -DECK_LENGTH / 2 + CENTERLINE_MARGIN;
      x <= DECK_LENGTH / 2 - CENTERLINE_MARGIN;
      x += CENTERLINE_LIGHT_SPACING
    ) {
      this.centerlineWavePositions.push(x + DECK_LENGTH / 2 - CENTERLINE_MARGIN);
      positions.push(x, y, 0);
      colors.push(LIGHT_IDLE_BRIGHTNESS, LIGHT_IDLE_BRIGHTNESS, LIGHT_IDLE_BRIGHTNESS);
    }

    const geometry = this.trackGeometry(new THREE.BufferGeometry());
    geometry.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
    this.centerlineColors = new THREE.Float32BufferAttribute(colors, 3);
    geometry.setAttribute("color", this.centerlineColors);
    this.object3d.add(
      new THREE.Points(
        geometry,
        this.track(
          new THREE.PointsMaterial({
            vertexColors: true,
            size: 1.1,
            sizeAttenuation: true,
            transparent: true,
            depthWrite: false,
          })
        )
      )
    );
  }

  private addBeacon(ship: THREE.Object3D): void {
    const mast = ship.getObjectByName(MESH.mast);
    if (!mast) {
      return;
    }
    const bounds = new THREE.Box3().setFromObject(mast);
    const center = bounds.getCenter(new THREE.Vector3());
    const position = new THREE.Vector3(center.x, bounds.max.y, center.z);

    const geometry = this.trackGeometry(new THREE.BufferGeometry());
    geometry.setAttribute(
      "position",
      new THREE.Float32BufferAttribute([position.x, position.y, position.z], 3)
    );
    this.beaconMaterial = this.track(
      new THREE.PointsMaterial({
        color: 0xff3524,
        size: 1.5,
        sizeAttenuation: true,
        transparent: true,
        depthWrite: false,
      })
    );
    this.object3d.add(new THREE.Points(geometry, this.beaconMaterial));

    // short range on purpose: a marker light, not a floodlight over the deck
    this.beaconLight = new THREE.PointLight(0xff3524, 0, BEACON_RANGE_METRES);
    this.beaconLight.position.copy(position);
    this.object3d.add(this.beaconLight);
  }

  /**
   * Re-parents each radar bar under a group at its own centre so it spins about
   * the mast rather than the model's shared origin. The pivot stays inside the
   * bar's original parent, leaving the ship hierarchy self-contained.
   */
  private collectRadarPivots(ship: THREE.Object3D): void {
    for (const name of MESH.radarBars) {
      const bar = ship.getObjectByName(name);
      if (!bar || !bar.parent) {
        continue;
      }
      const worldCentre = new THREE.Box3().setFromObject(bar).getCenter(new THREE.Vector3());
      const pivot = new THREE.Group();
      bar.parent.add(pivot);
      pivot.position.copy(bar.parent.worldToLocal(worldCentre));
      pivot.attach(bar);
      this.radarPivots.push(pivot);
    }
  }

  private spinRadars(deltaSeconds: number): void {
    const step = RADAR_SPIN_RADIANS_PER_SECOND * deltaSeconds;
    this.radarPivots.forEach((pivot) => {
      pivot.rotation.y += step;
    });
  }

  private blinkBeacon(deltaSeconds: number): void {
    this.blinkPhase = (this.blinkPhase + deltaSeconds) % BEACON_BLINK_PERIOD_SECONDS;
    const lit = this.blinkPhase < BEACON_BLINK_PERIOD_SECONDS / 2;
    if (this.beaconMaterial) {
      this.beaconMaterial.opacity = lit ? 1 : 0.12;
    }
    if (this.beaconLight) {
      this.beaconLight.intensity = lit ? BEACON_LIT_INTENSITY : 0;
    }
  }

  private advanceCenterlineWave(deltaSeconds: number): void {
    const colors = this.centerlineColors;
    if (!colors) {
      return;
    }
    const runLength = DECK_LENGTH - CENTERLINE_MARGIN * 2;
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
