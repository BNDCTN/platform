import * as THREE from "three";
import GameObject from "@/core/GameObject";
import createDeckTexture from "./deckTexture";
import {
  DECK_CENTER_Z,
  DECK_LENGTH,
  DECK_THICKNESS,
  DECK_TOP_Y,
  DECK_WIDTH,
  HULL_HEIGHT,
} from "../deckLayout";
import type PhysicsSystem from "@/core/systems/PhysicsSystem";

/** One human floor at this world scale (~8.5 units per meter). */
const FLOOR_HEIGHT = 26;

const ISLAND_X = 150;
const ISLAND_Z = 265;
const MAST_HEIGHT = 62;
const MAST_LEG_HEIGHT = 50;
const MAST_LEG_RAKE = 0.24;
/** Beacon sits this far above the mast top. */
const BEACON_CLEARANCE = 8;
const BEACON_BLINK_PERIOD_SECONDS = 1.6;
const RADAR_SPIN_RADIANS_PER_SECOND = 1.5;

/** Tapering island tiers, bottom to top; the bridge level overhangs as wings. */
const ISLAND_TIERS = [
  { length: 180, depth: 56, floors: 2, offsetX: 0 },
  { length: 145, depth: 50, floors: 2, offsetX: -8 },
  { length: 115, depth: 70, floors: 1, offsetX: -14 },
  { length: 60, depth: 46, floors: 1, offsetX: -6 },
];
/** Tiers below this height wear the darker hull tone. */
const UPPER_TIER_START_HEIGHT = FLOOR_HEIGHT * 4;
const WINDOW_BAND = { height: 7, proudBy: 1.5, belowCeiling: 11 };

const FUNNEL = { offsetX: 118, length: 44, depth: 30, floors: 3 };

const CENTERLINE_LIGHT_SPACING = 40;
const CENTERLINE_MARGIN = 40;
/** How fast the light wave travels toward the bow, world units per second. */
const CHASE_SPEED = 500;
const CHASE_TAIL_LENGTH = 220;
const LIGHT_IDLE_BRIGHTNESS = 0.18;

export default class Carrier extends GameObject {
  private chasePhase = 0;
  private blinkPhase = 0;
  private centerlineColors?: THREE.Float32BufferAttribute;
  /** Light positions pre-offset into wave-run coordinates (0..runLength). */
  private centerlineWavePositions: number[] = [];
  private radarBar?: THREE.Mesh;
  private beaconMaterial?: THREE.PointsMaterial;
  private beaconLight?: THREE.PointLight;

  private hullMaterial!: THREE.MeshPhongMaterial;
  private superstructureMaterial!: THREE.MeshPhongMaterial;
  private windowMaterial!: THREE.MeshPhongMaterial;

  constructor(private readonly physics: PhysicsSystem) {
    super();
  }

  public init(): void {
    this.hullMaterial = this.track(new THREE.MeshPhongMaterial({ color: 0x565c62 }));
    this.superstructureMaterial = this.track(new THREE.MeshPhongMaterial({ color: 0x6c737a }));
    this.windowMaterial = this.track(new THREE.MeshPhongMaterial({ color: 0x10171d }));

    const ship = this.buildShip();
    const { island, solidParts } = this.buildIsland();
    this.object3d.add(ship);
    this.object3d.add(island);

    this.buildEdgeLights();
    this.buildCenterlineLights();

    // the mast/antenna rigging stays out of the collider: a whole-island AABB
    // would put an invisible wall far above the visible structure
    this.trackBody(
      this.physics,
      this.physics.createCompoundBoxBody(this.object3d, [ship, ...solidParts], {
        friction: 1,
        entity: this,
      })
    );
  }

  public update(deltaSeconds: number): void {
    this.spinRadar(deltaSeconds);
    this.blinkBeacon(deltaSeconds);
    this.advanceCenterlineWave(deltaSeconds);
  }

  private buildShip(): THREE.Group {
    const ship = new THREE.Group();

    const hull = new THREE.Mesh(
      this.trackGeometry(
        new THREE.BoxBufferGeometry(DECK_LENGTH - 80, HULL_HEIGHT, DECK_WIDTH - 60)
      ),
      this.track(new THREE.MeshPhongMaterial({ color: 0x4a4f55 }))
    );
    hull.position.set(0, DECK_TOP_Y - DECK_THICKNESS - HULL_HEIGHT / 2 + 1, DECK_CENTER_Z);
    this.enableShadows(hull);
    ship.add(hull);

    const deckSideMaterial = this.track(new THREE.MeshPhongMaterial({ color: 0x33373b }));
    const deckTopMaterial = this.track(
      new THREE.MeshPhongMaterial({ color: 0xffffff, map: this.trackTexture(createDeckTexture()) })
    );
    // box face material order: +x, -x, +y (top), -y, +z, -z
    const deck = new THREE.Mesh(
      this.trackGeometry(new THREE.BoxBufferGeometry(DECK_LENGTH, DECK_THICKNESS, DECK_WIDTH)),
      [
        deckSideMaterial,
        deckSideMaterial,
        deckTopMaterial,
        deckSideMaterial,
        deckSideMaterial,
        deckSideMaterial,
      ]
    );
    deck.position.set(0, DECK_TOP_Y - DECK_THICKNESS / 2, DECK_CENTER_Z);
    this.enableShadows(deck);
    ship.add(deck);

    return ship;
  }

  /** `solidParts` are the collidable volumes; the mast rigging is visual only. */
  private buildIsland(): { island: THREE.Group; solidParts: THREE.Object3D[] } {
    const island = new THREE.Group();
    const solidParts: THREE.Object3D[] = [];

    const towerTopY = this.buildTiers(island, solidParts);
    solidParts.push(this.buildFunnel(island));
    this.buildMast(island, towerTopY);
    this.buildBeacon(island, towerTopY + MAST_HEIGHT + BEACON_CLEARANCE);

    return { island, solidParts };
  }

  /** Stacks the tiers with a window band per floor; returns the height of the top deck. */
  private buildTiers(island: THREE.Group, solidParts: THREE.Object3D[]): number {
    let bottomY = 0;
    for (const tier of ISLAND_TIERS) {
      const tierHeight = tier.floors * FLOOR_HEIGHT;
      const material =
        bottomY < UPPER_TIER_START_HEIGHT ? this.hullMaterial : this.superstructureMaterial;
      solidParts.push(
        this.addBox(island, tier.length, tierHeight, tier.depth, ISLAND_X + tier.offsetX, bottomY, material)
      );

      for (let floor = 0; floor < tier.floors; floor++) {
        this.addBox(
          island,
          tier.length + WINDOW_BAND.proudBy,
          WINDOW_BAND.height,
          tier.depth + WINDOW_BAND.proudBy,
          ISLAND_X + tier.offsetX,
          bottomY + floor * FLOOR_HEIGHT + FLOOR_HEIGHT - WINDOW_BAND.belowCeiling,
          this.windowMaterial
        );
      }
      bottomY += tierHeight;
    }
    return bottomY;
  }

  private buildFunnel(island: THREE.Group): THREE.Mesh {
    const funnel = this.addBox(
      island,
      FUNNEL.length,
      FUNNEL.floors * FLOOR_HEIGHT,
      FUNNEL.depth,
      ISLAND_X + FUNNEL.offsetX,
      0,
      this.hullMaterial
    );
    this.addBox(island, 2, 22, 2, ISLAND_X + FUNNEL.offsetX, FUNNEL.floors * FLOOR_HEIGHT, this.hullMaterial);
    return funnel;
  }

  /** Lattice mast centered on the top cab: vertical core, raked legs, crossbars, radar. */
  private buildMast(island: THREE.Group, baseY: number): void {
    const mastX = ISLAND_X - 6;

    this.addBox(island, 4, MAST_HEIGHT, 4, mastX, baseY, this.hullMaterial);
    this.addBox(island, 3, MAST_LEG_HEIGHT, 3, mastX - 12, baseY, this.hullMaterial).rotation.z =
      -MAST_LEG_RAKE;
    this.addBox(island, 3, MAST_LEG_HEIGHT, 3, mastX + 12, baseY, this.hullMaterial).rotation.z =
      MAST_LEG_RAKE;
    this.addBox(island, 34, 2.5, 2.5, mastX, baseY + 24, this.hullMaterial);
    this.addBox(island, 24, 2.5, 2.5, mastX, baseY + 44, this.hullMaterial);
    this.addBox(island, 2, 30, 2, ISLAND_X + 30, baseY, this.hullMaterial);

    this.radarBar = this.addBox(
      island,
      44,
      3,
      6,
      mastX,
      baseY + MAST_HEIGHT,
      this.superstructureMaterial
    );
  }

  private buildBeacon(island: THREE.Group, topY: number): void {
    const position = new THREE.Vector3(ISLAND_X - 6, DECK_TOP_Y + topY, ISLAND_Z);

    const geometry = this.trackGeometry(new THREE.BufferGeometry());
    geometry.setAttribute(
      "position",
      new THREE.Float32BufferAttribute([position.x, position.y, position.z], 3)
    );
    this.beaconMaterial = this.track(
      new THREE.PointsMaterial({
        color: 0xff3524,
        size: 6,
        sizeAttenuation: true,
        transparent: true,
        depthWrite: false,
      })
    );
    island.add(new THREE.Points(geometry, this.beaconMaterial));

    this.beaconLight = new THREE.PointLight(0xff3524, 0, 220);
    this.beaconLight.position.copy(position);
    island.add(this.beaconLight);
  }

  /** Adds a shadow-casting box whose `bottomY` is measured up from the deck. */
  private addBox(
    parent: THREE.Group,
    width: number,
    height: number,
    depth: number,
    x: number,
    bottomY: number,
    material: THREE.Material
  ): THREE.Mesh {
    const mesh = new THREE.Mesh(
      this.trackGeometry(new THREE.BoxBufferGeometry(width, height, depth)),
      material
    );
    mesh.position.set(x, DECK_TOP_Y + bottomY + height / 2, ISLAND_Z);
    this.enableShadows(mesh);
    parent.add(mesh);
    return mesh;
  }

  private buildEdgeLights(): void {
    const positions: number[] = [];
    const y = DECK_TOP_Y + 1;
    const portEdgeZ = DECK_CENTER_Z - DECK_WIDTH / 2 + 6;
    const starboardEdgeZ = DECK_CENTER_Z + DECK_WIDTH / 2 - 6;

    for (let x = -DECK_LENGTH / 2 + 30; x <= DECK_LENGTH / 2 - 30; x += 45) {
      positions.push(x, y, portEdgeZ);
      positions.push(x, y, starboardEdgeZ);
    }
    for (let z = portEdgeZ + 4; z <= starboardEdgeZ - 4; z += 16) {
      positions.push(DECK_LENGTH / 2 - 8, y, z);
    }

    const geometry = this.trackGeometry(new THREE.BufferGeometry());
    geometry.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
    const material = this.track(
      new THREE.PointsMaterial({
        color: 0xffe9a8,
        size: 3.5,
        sizeAttenuation: true,
        transparent: true,
        opacity: 0.95,
        depthWrite: false,
      })
    );
    this.object3d.add(new THREE.Points(geometry, material));
  }

  /** Centerline strobes: a light wave runs toward the bow, marking the takeoff direction. */
  private buildCenterlineLights(): void {
    const positions: number[] = [];
    const colors: number[] = [];
    this.centerlineWavePositions = [];
    const y = DECK_TOP_Y + 1;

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
    const material = this.track(
      new THREE.PointsMaterial({
        vertexColors: true,
        size: 5,
        sizeAttenuation: true,
        transparent: true,
        depthWrite: false,
      })
    );
    this.object3d.add(new THREE.Points(geometry, material));
  }

  private spinRadar(deltaSeconds: number): void {
    if (this.radarBar) {
      this.radarBar.rotation.y += RADAR_SPIN_RADIANS_PER_SECOND * deltaSeconds;
    }
  }

  private blinkBeacon(deltaSeconds: number): void {
    this.blinkPhase = (this.blinkPhase + deltaSeconds) % BEACON_BLINK_PERIOD_SECONDS;
    const lit = this.blinkPhase < BEACON_BLINK_PERIOD_SECONDS / 2;
    if (this.beaconMaterial) {
      this.beaconMaterial.opacity = lit ? 1 : 0.12;
    }
    if (this.beaconLight) {
      this.beaconLight.intensity = lit ? 1.4 : 0;
    }
  }

  private advanceCenterlineWave(deltaSeconds: number): void {
    if (!this.centerlineColors) {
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
      this.centerlineColors?.setXYZ(index, brightness, brightness * 0.85, brightness * 0.45);
    });
    this.centerlineColors.needsUpdate = true;
  }
}
