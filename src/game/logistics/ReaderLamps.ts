import * as THREE from "three";
import GameObject from "@/core/GameObject";
import type { LocationId } from "@/game/logistics/model/LevelDefinition";
import { DOOR_WIDTH_METERS, WALL } from "./constants";
import { DOORS, Door, FloorPoint } from "./layout";

const LAMP = { widthMeters: 0.36, heightMeters: 0.18, besideDoorMeters: 0.3 };
export const LAMP_TOP_METERS = WALL.heightMeters + LAMP.heightMeters;
const IDLE_COLOR = new THREE.Color(0x4a6772);
const READ_COLOR = new THREE.Color(0xa6f4ff);
const CALL_COLOR = new THREE.Color(0xff8a3c);
const READ_FLASH_SECONDS = 0.45;
/** A call's lamp breathes about once a second: noticed, not alarming. */
const CALL_PULSES_PER_SECOND = 1.1;

interface Lamp {
  material: THREE.MeshBasicMaterial;
  flashSecondsLeft: number;
  isCalling: boolean;
}

/**
 * One lamp on the wall beside each location's door. It flashes when the
 * location's reader sees a cylinder arrive or leave, and pulses for as long as
 * a call is open there.
 */
export default class ReaderLamps extends GameObject {
  private readonly lamps = new Map<LocationId, Lamp>();
  private pulseSeconds = 0;

  constructor(private readonly locationIds: readonly LocationId[]) {
    super();
  }

  public init(): void {
    const housing = this.trackGeometry(
      new THREE.BoxGeometry(LAMP.widthMeters, LAMP.heightMeters, LAMP.widthMeters)
    );
    this.locationIds.forEach((locationId) => {
      const door = DOORS.find((candidate) => candidate.leadsTo === locationId);
      if (!door) {
        return;
      }
      const material = this.track(new THREE.MeshBasicMaterial({ color: IDLE_COLOR }));
      const bulb = new THREE.Mesh(housing, material);
      placeBesideDoor(bulb.position, door);
      this.object3d.add(bulb);
      this.lamps.set(locationId, { material, flashSecondsLeft: 0, isCalling: false });
    });
  }

  public update(deltaSeconds: number): void {
    this.pulseSeconds += deltaSeconds;
    const callGlow =
      0.5 + 0.5 * Math.sin(this.pulseSeconds * CALL_PULSES_PER_SECOND * Math.PI * 2);

    this.lamps.forEach((lamp) => {
      lamp.flashSecondsLeft = Math.max(0, lamp.flashSecondsLeft - deltaSeconds);
      lamp.material.color.copy(IDLE_COLOR);
      if (lamp.isCalling) {
        lamp.material.color.lerp(CALL_COLOR, callGlow);
      }
      lamp.material.color.lerp(READ_COLOR, lamp.flashSecondsLeft / READ_FLASH_SECONDS);
    });
  }

  public flash(locationId: LocationId): void {
    const lamp = this.lamps.get(locationId);
    if (lamp) {
      lamp.flashSecondsLeft = READ_FLASH_SECONDS;
    }
  }

  public setCalling(locationId: LocationId, isCalling: boolean): void {
    const lamp = this.lamps.get(locationId);
    if (lamp) {
      lamp.isCalling = isCalling;
    }
  }
}

/** On top of the wall, at the edge of the doorway. */
function placeBesideDoor(position: THREE.Vector3, door: Door): void {
  const { x, z } = lampPointBeside(door);
  position.set(x, LAMP_TOP_METERS - LAMP.heightMeters / 2, z);
}

export function lampPointBeside(door: Door): FloorPoint {
  const point = { x: door.x, z: door.z };
  point[door.wallRunsAlong] -= DOOR_WIDTH_METERS / 2 + LAMP.besideDoorMeters;
  return point;
}
