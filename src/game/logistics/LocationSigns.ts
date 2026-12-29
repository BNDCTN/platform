import * as THREE from "three";
import LowPolyObject from "@/core/lowpoly/LowPolyObject";
import { box, mergeParts } from "@/core/lowpoly/lowPoly";
import type Location from "@/game/logistics/model/Location";
import { TYPEFACE_STACK } from "@/game/logistics/ui/typeface";
import { FloorPoint, ROOMS, RoomId, centerOf } from "./layout";
import { STRINGS } from "./strings";

/**
 * Painted on the floor rather than laid over the picture: the game's update
 * runs before the camera's, so anything projected through the camera would
 * trail the scene by a frame.
 */
const NAME = {
  canvasPixels: { width: 1024, height: 256 },
  widestMeters: 6.4,
  roomMarginMeters: 1.2,
  fontPixels: 132,
  color: "rgba(38, 54, 66, 0.5)",
  /** Clear of the zone line, which is 2 cm proud of the floor. */
  heightAboveFloorMeters: 0.03,
  northOfRoomCenterMeters: 0.5,
};

const TILE = {
  sizeMeters: 0.6,
  pitchMeters: 0.8,
  thicknessMeters: 0.04,
  southOfRoomCenterMeters: 1,
};
const TILE_COLORS = {
  inNorm: 0x3fae6a,
  short: 0xd9534f,
  surplus: 0xe6a23c,
  /** An empty place the minimum still needs, against one the norm merely allows. */
  owed: 0xe9b3ae,
  spare: 0x9ba6ad,
};
const TINTED = 0xffffff;

/** A word painted flat on the floor, centered on a point. */
export interface FloorCaption {
  text: string;
  at: FloorPoint;
  widthMeters: number;
}

interface StockBoard {
  location: Location;
  firstTileIndex: number;
}

/**
 * Each room's name, and for a location held to a minimum one tile per cylinder
 * of its norm: filled for a cylinder in stock, red while the stock is short.
 */
export default class LocationSigns extends LowPolyObject {
  private tiles?: THREE.InstancedMesh;
  private readonly boards: StockBoard[] = [];
  private readonly tileColor = new THREE.Color();

  constructor(
    private readonly namedRooms: readonly RoomId[],
    private readonly locations: readonly Location[],
    private readonly captions: readonly FloorCaption[]
  ) {
    super();
  }

  public init(): void {
    [...this.namedRooms.map(roomName), ...this.captions].forEach((caption) =>
      this.object3d.add(this.paintOnFloor(caption))
    );
    this.layTiles();
    this.update();
  }

  public update(): void {
    if (!this.tiles) {
      return;
    }
    for (const { location, firstTileIndex } of this.boards) {
      const { min, max } = location.definition.norm;
      const stock = location.stock;
      for (let tile = 0; tile < max; tile += 1) {
        this.tileColor.setHex(tileColor(tile, stock, min, max));
        this.tiles.setColorAt(firstTileIndex + tile, this.tileColor);
      }
    }
    if (this.tiles.instanceColor) {
      this.tiles.instanceColor.needsUpdate = true;
    }
  }

  public dispose(): void {
    // not covered by the tracking helpers: an InstancedMesh owns its per-copy buffers
    this.tiles?.dispose();
    super.dispose();
  }

  private paintOnFloor(caption: FloorCaption): THREE.Mesh {
    const depth = (caption.widthMeters * NAME.canvasPixels.height) / NAME.canvasPixels.width;
    const texture = this.trackTexture(new THREE.CanvasTexture(nameCanvas(caption.text)));
    texture.colorSpace = THREE.SRGBColorSpace;
    const sign = new THREE.Mesh(
      this.trackGeometry(new THREE.PlaneGeometry(caption.widthMeters, depth)),
      this.track(new THREE.MeshBasicMaterial({ map: texture, transparent: true, depthWrite: false }))
    );
    sign.rotation.x = -Math.PI / 2;
    sign.position.set(caption.at.x, NAME.heightAboveFloorMeters, caption.at.z);
    return sign;
  }

  private layTiles(): void {
    const held = this.locations.filter((location) => location.isHeldToMinimum);
    const tileCount = held.reduce((count, location) => count + location.definition.norm.max, 0);
    if (tileCount === 0) {
      return;
    }
    const tileShape = box(TILE.sizeMeters, TILE.thicknessMeters, TILE.sizeMeters);
    this.tiles = new THREE.InstancedMesh(
      this.trackGeometry(mergeParts([{ shape: tileShape, at: [0, 0, 0], color: TINTED }])),
      this.paint,
      tileCount
    );
    this.tiles.receiveShadow = true;

    const placement = new THREE.Matrix4();
    let nextTileIndex = 0;
    held.forEach((location) => {
      const center = centerOf(ROOMS[location.id]);
      const { max } = location.definition.norm;
      this.boards.push({ location, firstTileIndex: nextTileIndex });
      for (let tile = 0; tile < max; tile += 1) {
        placement.makeTranslation(
          center.x + (tile - (max - 1) / 2) * TILE.pitchMeters,
          TILE.thicknessMeters / 2,
          center.z + TILE.southOfRoomCenterMeters
        );
        this.tiles?.setMatrixAt(nextTileIndex, placement);
        nextTileIndex += 1;
      }
    });
    this.object3d.add(this.tiles);
  }
}

function roomName(room: RoomId): FloorCaption {
  const bounds = ROOMS[room];
  const center = centerOf(bounds);
  return {
    text: STRINGS.roomNames[room],
    at: { x: center.x, z: center.z - NAME.northOfRoomCenterMeters },
    widthMeters: Math.min(NAME.widestMeters, bounds.maxX - bounds.minX - NAME.roomMarginMeters),
  };
}

function tileColor(tile: number, stock: number, min: number, max: number): number {
  if (tile >= stock) {
    return tile < min ? TILE_COLORS.owed : TILE_COLORS.spare;
  }
  if (stock > max) {
    return TILE_COLORS.surplus;
  }
  return stock < min ? TILE_COLORS.short : TILE_COLORS.inNorm;
}

/** The text is shrunk to the canvas when a long name would not fit at full size. */
function nameCanvas(name: string): HTMLCanvasElement {
  const canvas = document.createElement("canvas");
  canvas.width = NAME.canvasPixels.width;
  canvas.height = NAME.canvasPixels.height;
  const context = canvas.getContext("2d");
  if (!context) {
    return canvas;
  }
  const fontAt = (pixels: number): string => `700 ${pixels}px ${TYPEFACE_STACK}`;
  context.font = fontAt(NAME.fontPixels);
  const fit = Math.min(1, (canvas.width * 0.96) / context.measureText(name).width);
  context.font = fontAt(NAME.fontPixels * fit);
  context.textAlign = "center";
  context.textBaseline = "middle";
  context.fillStyle = NAME.color;
  context.fillText(name, canvas.width / 2, canvas.height / 2);
  return canvas;
}
