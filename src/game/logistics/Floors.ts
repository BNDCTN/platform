import * as THREE from "three";
import LowPolyObject from "@/core/lowpoly/LowPolyObject";
import { Part, box } from "@/core/lowpoly/lowPoly";
import type { LocationId } from "@/game/logistics/model/LevelDefinition";
import { DOOR_WIDTH_METERS, ROOM_COLORS, SHUT_ROOM_COLOR, WALL } from "./constants";
import { DOORS, Door, ENTRANCES, ROOMS, Rect, RoomId, WallOpening, centerOf } from "./layout";
import { Finish, Patch, finishTexture, patchGeometry } from "./surfaces";

const ROOM_FINISHES: Record<RoomId, Finish> = {
  ramp: "concrete",
  central: "concrete",
  corridor: "slabs",
  terapia: "tiles",
  khirurhiia: "tiles",
  kardiolohiia: "tiles",
  reanimatsiia: "tiles",
  skhid: "concrete",
};

/** The reader's zone is the room; a line on the floor shows where it ends. */
const ZONE_LINE = { insetMeters: 0.45, widthMeters: 0.12, heightMeters: 0.02, shade: 0.78 };
const ROOMS_WITHOUT_READER: ReadonlySet<RoomId> = new Set<RoomId>(["ramp", "corridor"]);

/**
 * A line in each department's color runs from the central store's door along
 * the corridor to that department's door. Lines to the northern doors keep to
 * the north of the corridor's middle and the nearest door takes the outermost
 * lane, so no line ever crosses another.
 */
const WAYFINDING_LANES: ReadonlyArray<{ leadsTo: LocationId; z: number }> = [
  { leadsTo: "terapia", z: 11.6 },
  { leadsTo: "kardiolohiia", z: 11.75 },
  { leadsTo: "skhid", z: 11.9 },
  { leadsTo: "reanimatsiia", z: 12.25 },
  { leadsTo: "khirurhiia", z: 12.4 },
];
const WAYFINDING = {
  startsAtX: ROOMS.corridor.minX + 0.5,
  widthMeters: 0.1,
  heightMeters: 0.012,
  shade: 0.68,
};

const THRESHOLD = { depthMeters: WALL.thicknessMeters + 0.06, heightMeters: 0.014, color: 0xa9b3bb };

/** Along the curb the truck backs up to: stand clear until it has stopped. */
const CURB_STRIP: Patch = {
  rect: {
    minX: ROOMS.ramp.minX + 0.25,
    maxX: ROOMS.ramp.minX + 1.05,
    minZ: ROOMS.ramp.minZ + 0.3,
    maxZ: ROOMS.ramp.maxZ - 0.3,
  },
  color: 0xe3e7ea,
  y: 0.004,
};

/** The floor of every room and what is painted on it. Rooms this shift does not use are grayed. */
export default class Floors extends LowPolyObject {
  constructor(private readonly openRooms: ReadonlySet<RoomId>) {
    super();
  }

  public init(): void {
    const finishes = [...new Set(Object.values(ROOM_FINISHES))];
    const markings = this.assemble(
      [...this.zoneLines(), ...this.wayfindingLines(), ...this.thresholds()],
      { castsShadows: false }
    ).root;
    // paint lies in whatever shadow the floor under it is in
    markings.traverse((marking) => {
      marking.receiveShadow = true;
    });
    this.object3d.add(
      ...finishes.map((finish) => this.laid(finish, this.roomPatches(finish))),
      markings
    );
    if (this.openRooms.has("ramp")) {
      this.object3d.add(this.laid("zebra", [CURB_STRIP]));
    }
  }

  private laid(finish: Finish, patches: readonly Patch[]): THREE.Mesh {
    const floor = new THREE.Mesh(
      this.trackGeometry(patchGeometry(patches, finish)),
      this.track(
        new THREE.MeshLambertMaterial({
          map: this.trackTexture(finishTexture(finish)),
          vertexColors: true,
        })
      )
    );
    floor.receiveShadow = true;
    return floor;
  }

  private roomPatches(finish: Finish): Patch[] {
    return (Object.keys(ROOMS) as RoomId[])
      .filter((room) => ROOM_FINISHES[room] === finish)
      .map((room) => ({
        rect: ROOMS[room],
        color: this.openRooms.has(room) ? ROOM_COLORS[room] : SHUT_ROOM_COLOR,
      }));
  }

  private zoneLines(): Part[] {
    return (Object.keys(ROOMS) as RoomId[])
      .filter((room) => this.openRooms.has(room) && !ROOMS_WITHOUT_READER.has(room))
      .flatMap((room) => zoneLine(ROOMS[room], shaded(ROOM_COLORS[room], ZONE_LINE.shade)));
  }

  private wayfindingLines(): Part[] {
    return WAYFINDING_LANES.filter(({ leadsTo }) => this.openRooms.has(leadsTo)).flatMap(
      ({ leadsTo, z }) => {
        const door = DOORS.find((candidate) => candidate.leadsTo === leadsTo);
        return door ? wayfindingLine(door, z, shaded(ROOM_COLORS[leadsTo], WAYFINDING.shade)) : [];
      }
    );
  }

  private thresholds(): Part[] {
    const doorsInUse: WallOpening[] = DOORS.filter((door) => this.openRooms.has(door.leadsTo));
    return [...doorsInUse, ...ENTRANCES].map((door): Part => {
      const alongX = door.wallRunsAlong === "x";
      return {
        shape: box(
          alongX ? DOOR_WIDTH_METERS : THRESHOLD.depthMeters,
          THRESHOLD.heightMeters,
          alongX ? THRESHOLD.depthMeters : DOOR_WIDTH_METERS
        ),
        at: [door.x, THRESHOLD.heightMeters / 2, door.z],
        color: THRESHOLD.color,
      };
    });
  }
}

function shaded(color: number, shade: number): number {
  return new THREE.Color(color).multiplyScalar(shade).getHex();
}

/** East along its lane to the door's x, then across the corridor to the doorstep. */
function wayfindingLine(door: Door, laneZ: number, color: number): Part[] {
  const { startsAtX, widthMeters, heightMeters } = WAYFINDING;
  const y = heightMeters / 2;
  const endsAtX = door.x + widthMeters / 2;
  return [
    {
      shape: box(endsAtX - startsAtX, heightMeters, widthMeters),
      at: [(startsAtX + endsAtX) / 2, y, laneZ],
      color,
    },
    {
      shape: box(widthMeters, heightMeters, Math.abs(door.z - laneZ)),
      at: [door.x, y, (door.z + laneZ) / 2],
      color,
    },
  ];
}

function zoneLine(room: Rect, color: number): Part[] {
  const { insetMeters, widthMeters, heightMeters } = ZONE_LINE;
  const center = centerOf(room);
  const lengthX = room.maxX - room.minX - insetMeters * 2;
  const lengthZ = room.maxZ - room.minZ - insetMeters * 2;
  const y = heightMeters / 2;

  const alongX = (z: number): Part => ({
    shape: box(lengthX, heightMeters, widthMeters),
    at: [center.x, y, z],
    color,
  });
  const alongZ = (x: number): Part => ({
    shape: box(widthMeters, heightMeters, lengthZ),
    at: [x, y, center.z],
    color,
  });
  return [
    alongX(room.minZ + insetMeters),
    alongX(room.maxZ - insetMeters),
    alongZ(room.minX + insetMeters),
    alongZ(room.maxX - insetMeters),
  ];
}
