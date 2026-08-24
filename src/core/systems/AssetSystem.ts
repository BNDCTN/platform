import * as THREE from "three";
import { FBXLoader } from "three/examples/jsm/loaders/FBXLoader";
import { RGBELoader } from "three/examples/jsm/loaders/RGBELoader";
import System from "./System";

type LoadedAsset = THREE.Texture | THREE.Group;

/** A URL is fetched once and cached; `instantiateModel` hands out copies of it. */
export default class AssetSystem extends System {
  private readonly cache = new Map<string, Promise<unknown>>();
  private readonly loadedAssets: LoadedAsset[] = [];

  /**
   * A private copy of the cached model. Cloning shares geometries and
   * materials, so the copy is cheap; what it buys is a hierarchy the caller may
   * scale, move and parent without every other user of the asset following.
   */
  public async instantiateModel(url: string): Promise<THREE.Group> {
    return (await this.loadModel(url)).clone();
  }

  /** The shared instance. Placing it in a scene claims it - use `instantiateModel` instead. */
  public loadModel(url: string): Promise<THREE.Group> {
    return this.loadCached(url, () => new FBXLoader().loadAsync(url) as Promise<THREE.Group>);
  }

  public loadTexture(url: string): Promise<THREE.Texture> {
    return this.loadCached(url, () => new THREE.TextureLoader().loadAsync(url) as Promise<THREE.Texture>);
  }

  public loadHDR(url: string): Promise<THREE.DataTexture> {
    return this.loadCached(url, () => new RGBELoader().loadAsync(url) as Promise<THREE.DataTexture>);
  }

  public dispose(): void {
    this.cache.clear();
    this.loadedAssets.forEach((asset) => this.disposeAsset(asset));
    this.loadedAssets.length = 0;
  }

  private loadCached<T extends LoadedAsset>(url: string, factory: () => Promise<T>): Promise<T> {
    let promise = this.cache.get(url) as Promise<T> | undefined;
    if (!promise) {
      promise = factory().then((asset) => {
        this.loadedAssets.push(asset);
        return asset;
      });
      // a failed load must not poison the cache for the rest of the session
      promise.catch(() => this.cache.delete(url));
      this.cache.set(url, promise);
    }
    return promise;
  }

  private disposeAsset(asset: LoadedAsset): void {
    if (asset instanceof THREE.Texture) {
      asset.dispose();
      return;
    }
    asset.traverse((child: THREE.Object3D) => {
      const mesh = child as THREE.Mesh;
      if (!mesh.isMesh) {
        return;
      }
      mesh.geometry.dispose();
      const materials = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
      materials.forEach((material) => material.dispose());
    });
  }
}
