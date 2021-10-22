import * as THREE from 'three';
import SkyControl from './SkyControl';
import LightingControl from '../lighting/LightingControl';

class LandscapeControl {

    private skyControl: any;
    private lightingControl: any;

    public platform: any;

    constructor(private scene: any) {
        this.skyControl = new SkyControl(scene);
        this.lightingControl = new LightingControl(scene);
        this.initialize();
    }

    private addPlatform() {
        const stoneTexture = new THREE.TextureLoader().load('assets/textures/stone-texture-025.jpg');
        stoneTexture.wrapS = THREE.RepeatWrapping;
        stoneTexture.wrapT = THREE.RepeatWrapping;
        stoneTexture.repeat.set(10, 10);
        const platformGeo = new THREE.BoxGeometry(10, 0.5, 10);
        const platformMaterial = new THREE.MeshPhysicalMaterial({color: 0xEEEEEE, map: stoneTexture});
        const platform = new THREE.Mesh(platformGeo, platformMaterial);
        platform.name = "Platform";
        this.scene.add(platform);
        // this.lightingControl.lightUpCorners(platform);

        this.platform = platform;
    }

    private initialize() {
        this.addPlatform();
    }
}

export default LandscapeControl;