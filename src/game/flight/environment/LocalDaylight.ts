import * as THREE from "three";
import { PLANET_CENTER } from "@/game/flight/planet";
import { FIRST_LIGHT_SUN_HEIGHT, FULL_DAY_SUN_HEIGHT } from "./Sky";

/** What lights a place at one end of the day, colors already multiplied by their intensities. */
export interface LightOfDay {
  /** The sky's fill on a face that looks straight up, and on one that looks straight down. */
  fromTheSky: THREE.Color;
  fromTheGround: THREE.Color;
  /** The sun by day, the moon by night. */
  direct: THREE.Color;
}

export interface DaylightTables {
  day: LightOfDay;
  night: LightOfDay;
  /** The sun on the sea's edge, before it climbs to its day color. */
  lowSun: THREE.Color;
  /** The sun's height at which its light is full; on the sea's edge it has none. */
  sunFullAtHeight: number;
  /** The moon's light is full once the sun is this far under the sea's edge. */
  moonFullWithSunUnderBy: number;
}

const SHADER_DECLARATIONS = /* glsl */ `
  uniform vec3 planetCenter;
  uniform vec3 sunOverThePlanet;
  uniform float firstLight;
  uniform float fullDay;
  varying float sunHeightHere;
  varying float daylightHere;
  varying vec3 skywardHereInView;
`;

const WHERE_ON_THE_PLANET = /* glsl */ `
  vec4 onThePlanet = vec4( transformed, 1.0 );
  #ifdef USE_INSTANCING
    onThePlanet = instanceMatrix * onThePlanet;
  #endif
  onThePlanet = modelMatrix * onThePlanet;
  vec3 skywardHere = normalize( onThePlanet.xyz - planetCenter );
  sunHeightHere = dot( skywardHere, sunOverThePlanet );
  daylightHere = smoothstep( firstLight, fullDay, sunHeightHere );
  skywardHereInView = ( viewMatrix * vec4( skywardHere, 0.0 ) ).xyz;
`;

const LIGHT_DECLARATIONS = /* glsl */ `
  uniform vec3 daySky;
  uniform vec3 dayGround;
  uniform vec3 nightSky;
  uniform vec3 nightGround;
  uniform vec3 sunlight;
  uniform vec3 lowSunlight;
  uniform vec3 moonlight;
  uniform float sunFullAtHeight;
  uniform float moonFullWithSunUnderBy;
  uniform float ownLightByNight;
`;

/** The same sums three's hemisphere and directional lights make, for the time of day at this fragment. */
const LIT_FOR_ITS_OWN_PLACE = /* glsl */ `
  float facingTheSky = 0.5 + 0.5 * dot( normal, normalize( skywardHereInView ) );
  vec3 lightHere = mix(
    mix( nightGround, nightSky, facingTheSky ),
    mix( dayGround, daySky, facingTheSky ),
    daylightHere
  );
  vec3 sunInView = ( viewMatrix * vec4( sunOverThePlanet, 0.0 ) ).xyz;
  float sunShare = smoothstep( 0.0, sunFullAtHeight, sunHeightHere );
  lightHere += mix( lowSunlight, sunlight, sunShare ) * sunShare * max( dot( normal, sunInView ), 0.0 );
  float moonShare = smoothstep( 0.0, moonFullWithSunUnderBy, -sunHeightHere );
  lightHere += moonlight * moonShare * max( dot( normal, -sunInView ), 0.0 );
  outgoingLight = diffuseColor.rgb * RECIPROCAL_PI * lightHere
    + totalEmissiveRadiance * mix( ownLightByNight, 1.0, daylightHere );
`;

const LAMP_DECLARATIONS = /* glsl */ `
  uniform vec3 lampsByDay;
  uniform float lampGainByNight;
`;

const LAMPS_LIT_FOR_THEIR_OWN_PLACE = /* glsl */ `
  outgoingLight = mix( outgoingLight * lampGainByNight, lampsByDay, daylightHere );
`;

/**
 * The scene's lights are set for one place, where the airplane is, and from up
 * high half the planet is in view. A material passed through here ignores them
 * and works out, vertex by vertex, the light of its own place from the same tables.
 *
 * Each rewrite fails the load if the line of three's shader it hangs on is gone.
 */
export default class LocalDaylight {
  private readonly placeUniforms: Record<string, THREE.IUniform>;
  private readonly lightUniforms: Record<string, THREE.IUniform>;

  constructor(sunDirection: THREE.Vector3, tables: DaylightTables) {
    this.placeUniforms = {
      planetCenter: { value: PLANET_CENTER },
      sunOverThePlanet: { value: sunDirection },
      firstLight: { value: FIRST_LIGHT_SUN_HEIGHT },
      fullDay: { value: FULL_DAY_SUN_HEIGHT },
    };
    this.lightUniforms = {
      daySky: { value: tables.day.fromTheSky },
      dayGround: { value: tables.day.fromTheGround },
      nightSky: { value: tables.night.fromTheSky },
      nightGround: { value: tables.night.fromTheGround },
      sunlight: { value: tables.day.direct },
      lowSunlight: { value: tables.lowSun },
      moonlight: { value: tables.night.direct },
      sunFullAtHeight: { value: tables.sunFullAtHeight },
      moonFullWithSunUnderBy: { value: tables.moonFullWithSunUnderBy },
    };
  }

  /**
   * `ownLightByNight` is the share of the material's emissive color left in
   * the dark: 0 for something that only looked self-lit because the day is bright.
   */
  public lightForItsOwnPlace(material: THREE.MeshLambertMaterial, ownLightByNight = 0): void {
    this.rewrite(material, "lit-for-its-own-place", LIGHT_DECLARATIONS, LIT_FOR_ITS_OWN_PLACE, {
      ...this.lightUniforms,
      ownLightByNight: { value: ownLightByNight },
    });
  }

  /**
   * Lamps: the material's own colors in the dark, multiplied by `gainByNight` -
   * past 1, or tone mapping leaves a lamp looking like paint - and one unlit
   * color by day.
   */
  public lightLampsForTheirOwnPlace(
    material: THREE.MeshBasicMaterial,
    lamps: { byDay: THREE.Color; gainByNight: number }
  ): void {
    this.rewrite(material, "lamps-for-their-own-place", LAMP_DECLARATIONS, LAMPS_LIT_FOR_THEIR_OWN_PLACE, {
      lampsByDay: { value: lamps.byDay },
      lampGainByNight: { value: lamps.gainByNight },
    });
  }

  private rewrite(
    material: THREE.Material,
    programName: string,
    fragmentDeclarations: string,
    lighting: string,
    uniforms: Record<string, THREE.IUniform>
  ): void {
    material.onBeforeCompile = (shader) => {
      Object.assign(shader.uniforms, this.placeUniforms, uniforms);
      shader.vertexShader = insertedAfter(shader.vertexShader, "#include <common>", SHADER_DECLARATIONS);
      shader.vertexShader = insertedAfter(shader.vertexShader, "#include <project_vertex>", WHERE_ON_THE_PLANET);
      shader.fragmentShader = insertedAfter(
        shader.fragmentShader,
        "#include <common>",
        SHADER_DECLARATIONS + fragmentDeclarations
      );
      shader.fragmentShader = insertedBefore(shader.fragmentShader, "#include <opaque_fragment>", lighting);
    };
    // three tells programs apart by this; two rewrites built from one function would otherwise share a program
    material.customProgramCacheKey = () => programName;
  }
}

function insertedAfter(shader: string, line: string, addition: string): string {
  return replacedOnce(shader, line, `${line}\n${addition}`);
}

function insertedBefore(shader: string, line: string, addition: string): string {
  return replacedOnce(shader, line, `${addition}\n${line}`);
}

function replacedOnce(shader: string, line: string, replacement: string): string {
  if (!shader.includes(line)) {
    throw new Error(`three's shader no longer contains: ${line}`);
  }
  return shader.replace(line, replacement);
}
