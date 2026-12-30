import * as THREE from "three";
import System from "./System";
import ResolutionGovernor from "./ResolutionGovernor";

const BAKE_CLIP_PLANES = { near: 0.1, far: 10 };

export interface RenderOptions {
  /**
   * Multisampled edges, on unless a game says otherwise. Smooth, and on an
   * integrated graphics card it can cost more than everything else in the
   * frame: it cannot be changed once the renderer exists.
   */
  antialias?: boolean;
}

export default class RenderSystem extends System {
  private readonly renderer: THREE.WebGLRenderer;
  private readonly resolution = new ResolutionGovernor();

  constructor({ antialias = true }: RenderOptions = {}) {
    super();
    this.renderer = new THREE.WebGLRenderer({ antialias, powerPreference: "high-performance" });
  }

  public get domElement(): HTMLCanvasElement {
    return this.renderer.domElement;
  }

  /** Share of the page's pixels being drawn along each axis right now, 1 at full sharpness. */
  public get resolutionScale(): number {
    return this.resolution.scale;
  }

  public initialize(): void {
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.renderer.setPixelRatio(this.resolution.scale);
  }

  /** Scene look is game-supplied; the engine default stays three's NoToneMapping. */
  public setToneMapping(toneMapping: THREE.ToneMapping, exposure: number): void {
    this.renderer.toneMapping = toneMapping;
    this.renderer.toneMappingExposure = exposure;
  }

  /**
   * Draws `surroundings` once, in all six directions from its origin, into a
   * cube map the caller owns and must dispose. For a sky or backdrop that is
   * costly to shade and never changes: as a `scene.background` it is then one
   * texture read per pixel. Half-float, so a sun stays brighter than white and
   * tone mapping still has something to work with.
   */
  public bakeSurroundings(surroundings: THREE.Scene, facePixels: number): THREE.WebGLCubeRenderTarget {
    const baked = new THREE.WebGLCubeRenderTarget(facePixels, { type: THREE.HalfFloatType });
    const views = new THREE.CubeCamera(BAKE_CLIP_PLANES.near, BAKE_CLIP_PLANES.far, baked);
    views.update(this.renderer, surroundings);
    return baked;
  }

  /**
   * Builds the shaders of everything in the scene now rather than on the frame
   * that first shows it. Worth calling again after switching something the
   * shaders are built around - whether any light casts shadows, say - so that
   * neither state stalls the game the first time it is met.
   */
  public precompile(scene: THREE.Scene, camera: THREE.Camera): void {
    this.renderer.compile(scene, camera);
  }

  public setSize(width: number, height: number): void {
    this.renderer.setSize(width, height);
  }

  /** Once per frame with how long the last one really took; see ResolutionGovernor. */
  public holdFrameRate(frameSeconds: number): void {
    if (this.resolution.noteFrame(frameSeconds)) {
      this.renderer.setPixelRatio(this.resolution.scale);
    }
  }

  public render(scene: THREE.Scene, camera: THREE.Camera): void {
    this.renderer.render(scene, camera);
  }

  public dispose(): void {
    this.renderer.dispose();
  }
}
