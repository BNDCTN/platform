import * as THREE from "three";

// x/y measured from the model's rearmost vertices; z = 0 because the airframe
// is centered on the entity origin
const NOZZLE_LOCAL_POSITION = new THREE.Vector3(-4.39, 0.89, 0);
const FLAME_LENGTH = 2.8;
const FLAME_VISIBLE_ABOVE_THROTTLE = 0.02;
const FLICKER_RADIANS_PER_SECOND = 30;
const NOZZLE_GLOW_RANGE_METERS = 14;
/** At full throttle. */
const NOZZLE_GLOW_INTENSITY = 14;

export default class Afterburner {
  private readonly group = new THREE.Group();
  private readonly fadeTexture = createFadeTexture();
  private readonly flameGeometry = new THREE.ConeGeometry(0.47, FLAME_LENGTH, 16, 1, true);
  private readonly coreGeometry = new THREE.SphereGeometry(0.37, 12, 12);
  private readonly flameMaterial = createGlowMaterial(0x8fc3ff, this.fadeTexture);
  private readonly haloMaterial = createGlowMaterial(0x4d8cff, this.fadeTexture);
  private readonly coreMaterial = createGlowMaterial(0xbfe0ff);
  private readonly flame: THREE.Mesh;
  private readonly halo: THREE.Mesh;
  private readonly core: THREE.Mesh;
  private readonly light = new THREE.PointLight(0x7fb2ff, 0, NOZZLE_GLOW_RANGE_METERS);
  private flickerPhase = 0;

  constructor(airframe: THREE.Object3D) {
    this.group.position.copy(NOZZLE_LOCAL_POSITION);
    // base at the nozzle, apex trailing along local +Y
    this.flameGeometry.translate(0, FLAME_LENGTH / 2, 0);

    this.flame = new THREE.Mesh(this.flameGeometry, this.flameMaterial);
    this.halo = new THREE.Mesh(this.flameGeometry, this.haloMaterial);
    // +Y (apex) turns to -X: the flame trails behind the jet
    this.flame.rotation.z = Math.PI / 2;
    this.halo.rotation.z = Math.PI / 2;
    this.core = new THREE.Mesh(this.coreGeometry, this.coreMaterial);
    this.light.position.set(-0.93, 0, 0);

    this.group.add(this.flame, this.halo, this.core, this.light);
    airframe.add(this.group);
  }

  public update(deltaSeconds: number, throttle: number): void {
    this.flickerPhase += deltaSeconds * FLICKER_RADIANS_PER_SECOND;
    const flicker =
      0.85 + 0.15 * Math.sin(this.flickerPhase) * Math.sin(this.flickerPhase * 1.7);

    const running = throttle > FLAME_VISIBLE_ABOVE_THROTTLE;
    this.flame.visible = running;
    this.halo.visible = running;
    this.core.visible = running;

    this.flameMaterial.opacity = 0.55 * throttle * flicker;
    this.haloMaterial.opacity = 0.22 * throttle * flicker;
    this.coreMaterial.opacity = 0.8 * throttle * flicker;
    this.light.intensity = NOZZLE_GLOW_INTENSITY * throttle * flicker;

    this.flame.scale.set(0.6 + 0.5 * throttle, 0.35 + 1.05 * throttle, 0.6 + 0.5 * throttle);
    this.halo.scale.set(1.1 + 0.7 * throttle, 0.3 + 0.85 * throttle, 1.1 + 0.7 * throttle);
  }

  public dispose(): void {
    this.group.removeFromParent();
    this.fadeTexture.dispose();
    this.flameGeometry.dispose();
    this.coreGeometry.dispose();
    this.flameMaterial.dispose();
    this.haloMaterial.dispose();
    this.coreMaterial.dispose();
  }
}

function createGlowMaterial(color: number, alphaMap?: THREE.Texture): THREE.MeshBasicMaterial {
  return new THREE.MeshBasicMaterial({
    color,
    ...(alphaMap ? { alphaMap } : {}),
    transparent: true,
    opacity: 0,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
}

function createFadeTexture(): THREE.CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = 2;
  canvas.height = 64;

  const context = canvas.getContext("2d");
  if (context) {
    const gradient = context.createLinearGradient(0, canvas.height, 0, 0);
    gradient.addColorStop(0, "#ffffff");
    gradient.addColorStop(0.35, "#999999");
    gradient.addColorStop(1, "#000000");
    context.fillStyle = gradient;
    context.fillRect(0, 0, canvas.width, canvas.height);
  }
  return new THREE.CanvasTexture(canvas);
}
