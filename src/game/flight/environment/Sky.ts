import * as THREE from "three";
import GameObject from "@/core/GameObject";
import { Random, between, seededRandom } from "@/core/seededRandom";
import { OVERLAY_LAYER } from "@/game/flight/constants";
import { PLANET_RADIUS_METERS, altitudeOf, anyDirection, skywardAt } from "@/game/flight/planet";

/**
 * It is the sky that turns, the sun and the stars together about the planet's
 * axis: from the ground that is the same thing, and nothing standing on the
 * planet has to move.
 */
const DAY_MINUTES = 20;
const SECONDS_PER_MINUTE = 60;
const DEGREES_PER_TURN = 360;
const CARRIER_LATITUDE_DEGREES = 25;
const STARTING_HOUR_ANGLE_DEGREES = 30;
const LATITUDE = THREE.MathUtils.degToRad(CARRIER_LATITUDE_DEGREES);
/** Chosen so the sun comes up over the carrier's stern and crosses to port of overhead. */
const PLANET_AXIS = new THREE.Vector3(0, -Math.sin(LATITUDE), -Math.cos(LATITUDE));
const SUN_AT_DAWN = new THREE.Vector3(-1, 0, 0);

/**
 * A sun height, here and everywhere else, is the sine of the sun's elevation
 * over the sea's edge. Daylight runs from first light, this far below that
 * edge, to full day this far above it.
 */
export const FIRST_LIGHT_SUN_HEIGHT = -0.14;
export const FULL_DAY_SUN_HEIGHT = 0.12;
/** Within this of the horizon, either side, the sky toward the sun is the color of a sunset. */
const DUSK_SUN_HEIGHT = 0.4;

/**
 * Radiance before tone mapping, which is why the day's numbers run past 1.
 * Kept this far apart on purpose: a horizon much brighter than this whites
 * out under the exposure the rest of the scene is lit for.
 */
const AIR = {
  zenithDay: new THREE.Color().setRGB(0.07, 0.24, 0.95),
  horizonDay: new THREE.Color().setRGB(0.62, 0.95, 1.55),
  zenithNight: new THREE.Color().setRGB(0.006, 0.012, 0.036),
  horizonNight: new THREE.Color().setRGB(0.035, 0.06, 0.13),
  sunsetGlow: new THREE.Color().setRGB(1.9, 0.62, 0.16),
  sunAtNoon: new THREE.Color().setRGB(1, 0.96, 0.88),
  sunAtDusk: new THREE.Color().setRGB(1, 0.42, 0.14),
  moon: new THREE.Color().setRGB(0.78, 0.84, 1),
};
const AIR_SCALE_HEIGHT_METERS = 9000;
const HORIZON_BAND_SHARPNESS = { atSeaLevel: 5, inSpace: 16 };
/** Four times the real disc, which at true size is two pixels wide. */
const SUN_DISC_DEGREES = 1.1;
const SUN_DISC_SOFT_EDGE_DEGREES = 0.15;
/** Larger than life for the same reason. The full moon stands opposite the sun. */
const MOON_DISC_DEGREES = 1.5;

/**
 * In daylight times the air left overhead. Gone early, because a star is added
 * to the picture after tone mapping, where a faint one still shows.
 */
const STARS_FADE_BETWEEN_SKY_BRIGHTNESS: readonly [number, number] = [0.02, 0.3];
/** A corner every three degrees: close enough for the pale band at the sea's edge. */
const DOME_FACETS = 64;
const STAR_COUNT = 1400;
const STAR_SEED = 91;
const STAR_PIXELS: readonly [number, number] = [1, 2.6];
const STAR_BRIGHTNESS: readonly [number, number] = [0.25, 1.4];

/**
 * The sky's colors are worked out at the dome's corners, and only the sun and
 * the moon, which are sharp, for every pixel. Shaded whole per pixel, the sky
 * was the costliest thing in the frame.
 */
const SKY_VERTEX_SHADER = /* glsl */ `
  uniform vec3 sunDirection;
  uniform vec3 skyward;
  uniform float horizonHeight;
  uniform float airAbove;
  uniform float horizonBandSharpness;
  uniform float firstLight;
  uniform float fullDay;
  uniform float duskHeight;
  uniform vec3 zenithDay;
  uniform vec3 horizonDay;
  uniform vec3 zenithNight;
  uniform vec3 horizonNight;
  uniform vec3 sunsetGlow;
  uniform vec3 sunAtNoon;
  uniform vec3 sunAtDusk;
  varying vec3 viewRay;
  varying vec3 air;
  varying vec4 sunColorAndDiscGain;
  varying vec2 sunAndMoonGlow;

  void main() {
    vec3 ray = normalize( mat3( modelMatrix ) * position );
    viewRay = ray;
    float aboveHorizon = clamp( ( dot( ray, skyward ) - horizonHeight ) / ( 1.0 - horizonHeight ), 0.0, 1.0 );
    // A ray that looks down toward the sea's edge passes nearest the planet
    // somewhere ahead, where it is another time of day: the sun's height is
    // taken there, which is what lights one side of the planet's rim from
    // space and leaves the other dark.
    float lookingDown = min( dot( skyward, ray ), 0.0 );
    vec3 skywardOfTheAir = normalize( skyward - ray * lookingDown );
    float seaEdgeDipThere = sqrt(
      max( horizonHeight * horizonHeight - lookingDown * lookingDown, 0.0 ) / ( 1.0 - lookingDown * lookingDown )
    );
    float sunHeight = dot( sunDirection, skywardOfTheAir ) + seaEdgeDipThere;
    float towardSun = max( dot( ray, sunDirection ), 0.0 );

    float day = smoothstep( firstLight, fullDay, sunHeight );
    float dusk = 1.0 - smoothstep( 0.0, duskHeight, abs( sunHeight ) );
    float horizonBand = pow( 1.0 - aboveHorizon, horizonBandSharpness );

    vec3 zenith = mix( zenithNight, zenithDay, day ) * airAbove;
    vec3 horizon = mix( horizonNight, horizonDay, day );
    horizon = mix( horizon, sunsetGlow * max( day, 0.15 ), dusk * ( 0.25 + 0.75 * towardSun * towardSun ) );
    air = mix( zenith, horizon, horizonBand );

    float sunClimbed = smoothstep( 0.0, duskHeight, sunHeight );
    float glare = mix( 0.3, 1.0, day );
    vec3 sunColor = mix( sunAtDusk, sunAtNoon, sunClimbed );
    air += sunColor * pow( towardSun, 14.0 ) * 0.1 * glare;
    // a low sun is dim enough to keep its color; a high one burns out to white
    sunColorAndDiscGain = vec4( sunColor, mix( 4.0, 30.0, sunClimbed ) );
    sunAndMoonGlow = vec2( 0.9 * glare, 0.12 * ( 1.0 - day ) );

    // turned with the camera but never moved by it, and pinned to the far plane
    vec4 clip = projectionMatrix * vec4( mat3( viewMatrix ) * ray, 1.0 );
    gl_Position = clip.xyww;
  }
`;

const SKY_FRAGMENT_SHADER = /* glsl */ `
  uniform vec3 sunDirection;
  uniform float sunDiscCos;
  uniform float sunEdgeCos;
  uniform float moonDiscCos;
  uniform float moonEdgeCos;
  uniform vec3 moon;
  varying vec3 viewRay;
  varying vec3 air;
  varying vec4 sunColorAndDiscGain;
  varying vec2 sunAndMoonGlow;

  void main() {
    vec3 sky = air;
    float towardSun = dot( normalize( viewRay ), sunDirection );
    // each matters within a few degrees of itself; past these cosines its glow is under a thousandth
    if ( towardSun > 0.96 ) {
      float disc = smoothstep( sunEdgeCos, sunDiscCos, towardSun );
      sky += sunColorAndDiscGain.rgb * ( disc * sunColorAndDiscGain.a + pow( towardSun, 220.0 ) * sunAndMoonGlow.x );
    } else if ( towardSun < -0.99 ) {
      float disc = smoothstep( moonEdgeCos, moonDiscCos, -towardSun );
      sky += moon * ( disc * 2.2 + pow( -towardSun, 600.0 ) * sunAndMoonGlow.y );
    }

    gl_FragColor = vec4( sky, 1.0 );
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

const STAR_VERTEX_SHADER = /* glsl */ `
  attribute float pixels;
  attribute float brightness;
  uniform float pixelRatio;
  varying float starBrightness;
  void main() {
    starBrightness = brightness;
    vec4 clip = projectionMatrix * vec4( mat3( viewMatrix ) * mat3( modelMatrix ) * position, 1.0 );
    gl_Position = clip.xyww;
    gl_PointSize = pixels * pixelRatio;
  }
`;

const STAR_FRAGMENT_SHADER = /* glsl */ `
  uniform float visibility;
  varying float starBrightness;
  void main() {
    gl_FragColor = vec4( vec3( starBrightness * visibility ), 1.0 );
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

/** 0 in the dark, 1 in full daylight. */
export function daylightFor(sunHeight: number): number {
  return THREE.MathUtils.smoothstep(sunHeight, FIRST_LIGHT_SUN_HEIGHT, FULL_DAY_SUN_HEIGHT);
}

export default class Sky extends GameObject {
  public readonly sunDirection = new THREE.Vector3();
  /** 0 stops the sun where it is. */
  public dayMinutes = DAY_MINUTES;
  /** 0 at dawn over the carrier, 90 at its noon, 180 at dusk. */
  public hourAngleDegrees = STARTING_HOUR_ANGLE_DEGREES;

  private dome?: THREE.ShaderMaterial;
  private domeMesh?: THREE.Mesh;
  private stars?: THREE.Points;
  private readonly haze = new THREE.FogExp2(0xffffff, 0);
  private readonly skywardThere = new THREE.Vector3();
  private readonly hazeRadiance = new THREE.Color();
  private readonly sunset = new THREE.Color();

  /** `exposure` is the scene's tone-mapping exposure: the haze has to be the color the horizon ends up on screen. */
  constructor(
    private readonly scene: THREE.Scene,
    private readonly eye: THREE.Object3D,
    private readonly exposure: number,
    private readonly hazeDensityPerMeter: number
  ) {
    super();
  }

  public init(): void {
    this.dome = this.track(
      new THREE.ShaderMaterial({
        vertexShader: SKY_VERTEX_SHADER,
        fragmentShader: SKY_FRAGMENT_SHADER,
        uniforms: this.domeUniforms(),
        side: THREE.BackSide,
        depthWrite: false,
      })
    );
    const dome = new THREE.Mesh(
      this.trackGeometry(new THREE.SphereGeometry(1, DOME_FACETS, DOME_FACETS)),
      this.dome
    );
    dome.frustumCulled = false;
    // after everything solid, so only the pixels still showing sky are shaded
    dome.renderOrder = 1;
    this.domeMesh = dome;

    this.stars = this.buildStars(seededRandom(STAR_SEED));
    this.object3d.add(dome, this.stars);

    this.haze.density = this.hazeDensityPerMeter;
    this.scene.fog = this.haze;
    this.turnTheSky(0);
    this.lookFromTheEye();
  }

  public update(deltaSeconds: number): void {
    this.turnTheSky(deltaSeconds);
    this.lookFromTheEye();
  }

  public dispose(): void {
    this.scene.fog = null;
    super.dispose();
  }

  public sunHeightAt(point: THREE.Vector3): number {
    return (
      this.sunDirection.dot(skywardAt(point, this.skywardThere)) +
      seaEdgeDipSine(Math.max(0, altitudeOf(point)))
    );
  }

  private turnTheSky(deltaSeconds: number): void {
    if (this.dayMinutes > 0) {
      const degreesPerSecond = DEGREES_PER_TURN / (this.dayMinutes * SECONDS_PER_MINUTE);
      this.hourAngleDegrees =
        (this.hourAngleDegrees + deltaSeconds * degreesPerSecond) % DEGREES_PER_TURN;
    }
    const turned = THREE.MathUtils.degToRad(this.hourAngleDegrees);
    this.sunDirection.copy(SUN_AT_DAWN).applyAxisAngle(PLANET_AXIS, turned);
    this.stars?.quaternion.setFromAxisAngle(PLANET_AXIS, turned);
  }

  private lookFromTheEye(): void {
    if (!this.dome || !this.stars) {
      return;
    }
    const altitude = Math.max(0, altitudeOf(this.eye.position));
    const airAbove = Math.exp(-altitude / AIR_SCALE_HEIGHT_METERS);
    const uniforms = this.dome.uniforms;
    const skyward = skywardAt(this.eye.position, uniforms.skyward.value);
    // the dome's rings are kept level with the sea's edge: the pale band there
    // is worked out at the dome's corners, and across rings that converge on a
    // pole it would come out as spikes
    this.domeMesh?.quaternion.setFromUnitVectors(THREE.Object3D.DEFAULT_UP, skyward);
    const sunHeight = this.sunHeightAt(this.eye.position);
    const day = daylightFor(sunHeight);
    // the pale band has to sit on the sea's edge, not at eye level
    uniforms.horizonHeight.value = -seaEdgeDipSine(altitude);
    uniforms.airAbove.value = airAbove;
    uniforms.horizonBandSharpness.value = THREE.MathUtils.lerp(
      HORIZON_BAND_SHARPNESS.inSpace,
      HORIZON_BAND_SHARPNESS.atSeaLevel,
      airAbove
    );
    (this.stars.material as THREE.ShaderMaterial).uniforms.visibility.value =
      1 - THREE.MathUtils.smoothstep(day * airAbove, ...STARS_FADE_BETWEEN_SKY_BRIGHTNESS);
    // the haze is the air: from high above there is little of it between the eye and the sea
    this.haze.density = this.hazeDensityPerMeter * airAbove;
    this.paintTheHaze(day, sunHeight);
  }

  /**
   * three mixes fog in after tone mapping, as a finished screen color. So the
   * haze is the horizon's radiance, away from the sun, put through the same
   * tone mapping here - or the far sea would end in a line against the sky.
   */
  private paintTheHaze(day: number, sunHeight: number): void {
    const dusk = 1 - THREE.MathUtils.smoothstep(Math.abs(sunHeight), 0, DUSK_SUN_HEIGHT);
    this.hazeRadiance
      .lerpColors(AIR.horizonNight, AIR.horizonDay, day)
      .lerp(this.sunset.copy(AIR.sunsetGlow).multiplyScalar(Math.max(day, 0.15)), dusk * 0.25);
    acesFilmic(this.hazeRadiance, this.exposure, this.haze.color);
  }

  private domeUniforms(): Record<string, THREE.IUniform> {
    const cosOf = (degrees: number): number => Math.cos(THREE.MathUtils.degToRad(degrees));
    return {
      sunDirection: { value: this.sunDirection },
      skyward: { value: new THREE.Vector3(0, 1, 0) },
      horizonHeight: { value: 0 },
      airAbove: { value: 1 },
      horizonBandSharpness: { value: HORIZON_BAND_SHARPNESS.atSeaLevel },
      firstLight: { value: FIRST_LIGHT_SUN_HEIGHT },
      fullDay: { value: FULL_DAY_SUN_HEIGHT },
      duskHeight: { value: DUSK_SUN_HEIGHT },
      sunDiscCos: { value: cosOf(SUN_DISC_DEGREES) },
      sunEdgeCos: { value: cosOf(SUN_DISC_DEGREES + SUN_DISC_SOFT_EDGE_DEGREES) },
      moonDiscCos: { value: cosOf(MOON_DISC_DEGREES) },
      moonEdgeCos: { value: cosOf(MOON_DISC_DEGREES + SUN_DISC_SOFT_EDGE_DEGREES) },
      ...Object.fromEntries(Object.entries(AIR).map(([name, color]) => [name, { value: color }])),
    };
  }

  private buildStars(random: Random): THREE.Points {
    const positions = new Float32Array(STAR_COUNT * 3);
    const pixels = new Float32Array(STAR_COUNT);
    const brightness = new Float32Array(STAR_COUNT);
    const direction = new THREE.Vector3();
    for (let star = 0; star < STAR_COUNT; star += 1) {
      anyDirection(random, direction).toArray(positions, star * 3);
      pixels[star] = between(random, ...STAR_PIXELS);
      brightness[star] = between(random, ...STAR_BRIGHTNESS);
    }
    const geometry = this.trackGeometry(new THREE.BufferGeometry());
    geometry.setAttribute("position", new THREE.BufferAttribute(positions, 3));
    geometry.setAttribute("pixels", new THREE.BufferAttribute(pixels, 1));
    geometry.setAttribute("brightness", new THREE.BufferAttribute(brightness, 1));

    const stars = new THREE.Points(
      geometry,
      this.track(
        new THREE.ShaderMaterial({
          vertexShader: STAR_VERTEX_SHADER,
          fragmentShader: STAR_FRAGMENT_SHADER,
          uniforms: { visibility: { value: 0 }, pixelRatio: { value: 1 } },
          blending: THREE.AdditiveBlending,
          transparent: true,
          depthWrite: false,
        })
      )
    );
    stars.frustumCulled = false;
    // see-through things are drawn far to near, measured to this object's origin: without this the stars land on top of clouds and smoke
    stars.renderOrder = -1;
    // kept out of the sea's mirror image, where a star is a blob four pixels wide
    stars.layers.set(OVERLAY_LAYER);
    return stars;
  }
}

/**
 * How far the sea's edge lies below eye level, as a sine. On a planet this
 * small that is 13 degrees at 300 m: the sun is still up for an airplane long
 * after it has set for the ship under it.
 */
function seaEdgeDipSine(altitudeMeters: number): number {
  const seaEdgeCos = PLANET_RADIUS_METERS / (PLANET_RADIUS_METERS + altitudeMeters);
  return Math.sqrt(1 - seaEdgeCos * seaEdgeCos);
}

/**
 * three's ACES filmic tone mapping, as its shaders apply it, for a color that
 * has to be worked out here and still match what they draw.
 */
function acesFilmic(radiance: THREE.Color, exposure: number, target: THREE.Color): THREE.Color {
  const scale = exposure / 0.6;
  const r = radiance.r * scale;
  const g = radiance.g * scale;
  const b = radiance.b * scale;
  const fitted = (v: number): number =>
    (v * (v + 0.0245786) - 0.000090537) / (v * (0.983729 * v + 0.432951) + 0.238081);
  const inR = fitted(0.59719 * r + 0.35458 * g + 0.04823 * b);
  const inG = fitted(0.076 * r + 0.90834 * g + 0.01566 * b);
  const inB = fitted(0.0284 * r + 0.13383 * g + 0.83777 * b);
  const clamp01 = (v: number): number => THREE.MathUtils.clamp(v, 0, 1);
  return target.setRGB(
    clamp01(1.60475 * inR - 0.53108 * inG - 0.07367 * inB),
    clamp01(-0.10208 * inR + 1.10813 * inG - 0.00605 * inB),
    clamp01(-0.00327 * inR - 0.07276 * inG + 1.07602 * inB)
  );
}
