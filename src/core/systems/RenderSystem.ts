import * as THREE from "three";
import System from "./System";

export default class RenderSystem extends System {
  private readonly renderer = new THREE.WebGLRenderer({ antialias: true });

  public get domElement(): HTMLCanvasElement {
    return this.renderer.domElement;
  }

  public initialize(): void {
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  }

  /** Scene look is game-supplied; the engine default stays three's NoToneMapping. */
  public setToneMapping(toneMapping: THREE.ToneMapping, exposure: number): void {
    this.renderer.toneMapping = toneMapping;
    this.renderer.toneMappingExposure = exposure;
  }

  public setSize(width: number, height: number): void {
    this.renderer.setSize(width, height);
  }

  public render(scene: THREE.Scene, camera: THREE.Camera): void {
    this.renderer.render(scene, camera);
  }

  public dispose(): void {
    this.renderer.dispose();
  }
}
