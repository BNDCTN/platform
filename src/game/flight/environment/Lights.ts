import * as THREE from "three";
import GameObject from "@/core/GameObject";
import type Sky from "./Sky";
import { daylightFor } from "./Sky";
import LocalDaylight, { DaylightTables } from "./LocalDaylight";
import { skywardAt } from "@/game/flight/planet";

const SUN_DISTANCE = 560;
const SKY_FILL_BY_DAY = 4.3;
const SUNLIGHT = 6.2;
const SKY_FILL_BY_NIGHT = 1.5;
const MOONLIGHT = 2;
// three dropped the legacy PI light multiplier in r155, so the intensities
// above are in the physical units the renderer now expects
const lit = (color: number, intensity: number): THREE.Color =>
  new THREE.Color(color).multiplyScalar(intensity);
const LIGHT: DaylightTables = {
  day: {
    fromTheSky: lit(0xcfe0ff, SKY_FILL_BY_DAY),
    fromTheGround: lit(0x2e3d34, SKY_FILL_BY_DAY),
    direct: lit(0xfff1dc, SUNLIGHT),
  },
  night: {
    fromTheSky: lit(0x33456f, SKY_FILL_BY_NIGHT),
    fromTheGround: lit(0x0b0f16, SKY_FILL_BY_NIGHT),
    direct: lit(0x9fb6ff, MOONLIGHT),
  },
  lowSun: lit(0xff9a52, SUNLIGHT),
  sunFullAtHeight: 0.3,
  moonFullWithSunUnderBy: 0.3,
};
/**
 * Shadows are drawn only this far around whatever the light follows. A map
 * that covered the whole ship at once spent most of its texels on empty sea.
 */
const SHADOW_HALF_WIDTH = 150;
const SHADOW_MAP_PIXELS = 2048;
const SHADOW_TEXEL_METERS = (SHADOW_HALF_WIDTH * 2) / SHADOW_MAP_PIXELS;
/**
 * Shadows are switched off altogether once the shadowed area has left
 * everything a shadow could fall on, and back on a little nearer than that so
 * the switch does not flutter. With them on, every lit pixel pays for a
 * filtered lookup into the shadow map whether a shadow reaches it or not.
 */
const SHADOWS_ON_WITHIN_METERS = SHADOW_HALF_WIDTH * 1.5;
const SHADOWS_OFF_BEYOND_METERS = SHADOW_HALF_WIDTH * 2;
/** With the light straight overhead "across it" has no meaning, and any axis will do. */
const LIGHT_OVERHEAD_BELOW_LENGTH_SQ = 1e-6;
const ANY_OTHER_AXIS = new THREE.Vector3(1, 0, 0);
/** A sun lower than this throws shadows longer than the map is wide. */
const SHADOWS_ABOVE_SUN_HEIGHT = 0.1;

/**
 * The directional light is the sun by day and the moon by night. The lights
 * are never hidden or added: three builds every lit shader around
 * how many there are, and a change of count is a freeze while they rebuild.
 */
export default class Lights extends GameObject {
  /** For what is seen from far enough off to be in another time of day than the airplane. */
  public readonly localDaylight: LocalDaylight;

  private sun?: THREE.DirectionalLight;
  private skyFill?: THREE.HemisphereLight;
  private followed?: THREE.Object3D;
  private nearShadowedGround = true;

  private readonly towardLight = new THREE.Vector3();
  private readonly acrossLight = new THREE.Vector3();
  private readonly upLight = new THREE.Vector3();
  private readonly origin = new THREE.Vector3();
  private readonly skyward = new THREE.Vector3(0, 1, 0);

  /** `shadowedGround` bounds everything a shadow could be seen on. */
  constructor(
    private readonly sky: Sky,
    private readonly shadowedGround: THREE.Box3
  ) {
    super();
    this.localDaylight = new LocalDaylight(sky.sunDirection, LIGHT);
  }

  public get castsShadows(): boolean {
    return this.sun?.castShadow ?? false;
  }

  /** Shaders are built around this, so both states are worth precompiling before the game starts. */
  public set castsShadows(enabled: boolean) {
    if (this.sun) {
      this.sun.castShadow = enabled;
    }
  }

  public init(): void {
    // the colors carry the intensities, so the two can be blended across the day as one
    this.skyFill = new THREE.HemisphereLight(LIGHT.day.fromTheSky, LIGHT.day.fromTheGround, 1);

    this.sun = new THREE.DirectionalLight(LIGHT.day.direct, 1);
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(SHADOW_MAP_PIXELS, SHADOW_MAP_PIXELS);
    this.sun.shadow.camera.left = -SHADOW_HALF_WIDTH;
    this.sun.shadow.camera.right = SHADOW_HALF_WIDTH;
    this.sun.shadow.camera.top = SHADOW_HALF_WIDTH;
    this.sun.shadow.camera.bottom = -SHADOW_HALF_WIDTH;
    this.sun.shadow.camera.near = 1;
    this.sun.shadow.camera.far = SUN_DISTANCE * 2;
    this.sun.shadow.bias = -0.0003;

    this.object3d.add(this.skyFill, this.sun, this.sun.target);
    this.update();
  }

  public follow(target: THREE.Object3D): void {
    this.followed = target;
  }

  public update(): void {
    const lit = this.followed?.position ?? this.origin;
    const sunHeight = this.sky.sunHeightAt(lit);
    this.setTheLightFor(sunHeight);
    // a hemisphere light shines from where it stands toward the origin: its place is its sky
    this.skyFill?.position.copy(skywardAt(lit, this.skyward));

    const metersFromShadowedGround = this.shadowedGround.distanceToPoint(lit);
    this.nearShadowedGround = this.nearShadowedGround
      ? metersFromShadowedGround < SHADOWS_OFF_BEYOND_METERS
      : metersFromShadowedGround < SHADOWS_ON_WITHIN_METERS;
    this.castsShadows = this.nearShadowedGround && sunHeight > SHADOWS_ABOVE_SUN_HEIGHT;
    this.aimAt(lit);
  }

  public dispose(): void {
    // the shadow map is a GPU render target that outlives the light otherwise
    this.sun?.shadow.map?.dispose();
    super.dispose();
  }

  private setTheLightFor(sunHeight: number): void {
    if (!this.sun || !this.skyFill) {
      return;
    }
    const day = daylightFor(sunHeight);
    this.skyFill.color.lerpColors(LIGHT.night.fromTheSky, LIGHT.day.fromTheSky, day);
    this.skyFill.groundColor.lerpColors(LIGHT.night.fromTheGround, LIGHT.day.fromTheGround, day);

    if (sunHeight >= 0) {
      const sunShare = THREE.MathUtils.smoothstep(sunHeight, 0, LIGHT.sunFullAtHeight);
      this.towardLight.copy(this.sky.sunDirection);
      this.sun.color.lerpColors(LIGHT.lowSun, LIGHT.day.direct, sunShare).multiplyScalar(sunShare);
    } else {
      // the planet is in the way of the sun; the moon stands opposite it and takes over as it sinks
      const moonShare = THREE.MathUtils.smoothstep(-sunHeight, 0, LIGHT.moonFullWithSunUnderBy);
      this.towardLight.copy(this.sky.sunDirection).negate();
      this.sun.color.copy(LIGHT.night.direct).multiplyScalar(moonShare);
    }
  }

  /**
   * Moves the shadow map in whole texels only. Sliding it by fractions makes
   * every shadow edge crawl as the airplane flies.
   */
  private aimAt(center: THREE.Vector3): void {
    if (!this.sun) {
      return;
    }
    this.acrossLight.crossVectors(this.skyward, this.towardLight);
    if (this.acrossLight.lengthSq() < LIGHT_OVERHEAD_BELOW_LENGTH_SQ) {
      this.acrossLight.crossVectors(ANY_OTHER_AXIS, this.towardLight);
    }
    this.acrossLight.normalize();
    this.upLight.crossVectors(this.towardLight, this.acrossLight);
    const snapped = (along: THREE.Vector3): number =>
      Math.round(center.dot(along) / SHADOW_TEXEL_METERS) * SHADOW_TEXEL_METERS;

    this.sun.target.position
      .copy(this.towardLight)
      .multiplyScalar(center.dot(this.towardLight))
      .addScaledVector(this.acrossLight, snapped(this.acrossLight))
      .addScaledVector(this.upLight, snapped(this.upLight));
    this.sun.position.copy(this.sun.target.position).addScaledVector(this.towardLight, SUN_DISTANCE);
  }
}
