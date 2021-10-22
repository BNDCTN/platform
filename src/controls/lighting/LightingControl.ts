import {singleton} from '../../utils/decorators';
import * as THREE from 'three';

// @singleton
class LightingControl {

    private readonly mainLightPosX = -45;
    private readonly mainLightPosY = 100;
    private readonly mainLightPosZ = 5;

    private mainLightGeo: any;
    private mainLightMaterial: any;
    private mainLightMesh: any;

    public mainLight: any;

    constructor(private scene: any) {
        this.setMainLight();
    }

    public lightUpCorners(object: {uuid: string, geometry: any, position: any}): void {
        if (this.scene.children.find((child: {uuid: string}) => child.uuid === object.uuid)) {
            const pointLights = (new Array(4)).fill(null).map(() => new THREE.PointLight(0xAAAAAA, 5, 15, 2));

            const { depth, width, height } = object.geometry.parameters;
            const { x, y, z } = object.position;
            const lightYPos = y + height + 10;
            const depthMid = depth / 2;
            const widthMid = width / 2;

            pointLights[0].position.set(x - depthMid, lightYPos, z - widthMid);
            pointLights[1].position.set(x - depthMid, lightYPos, z + widthMid);
            pointLights[2].position.set(x + depthMid, lightYPos, z - widthMid);
            pointLights[3].position.set(x + depthMid, lightYPos, z + widthMid);

            pointLights.forEach((light) => {
                this.scene.add(light);
            });
        }
    }

    private setMainLight() {
        this.mainLightGeo       = new THREE.SphereGeometry(5, 32, 32);
        this.mainLightMaterial  = new THREE.MeshBasicMaterial({ color: 0xFFFFEE });
        this.mainLightMesh      = new THREE.Mesh(this.mainLightGeo, this.mainLightMaterial);
        this.mainLight          = new THREE.PointLight(0xAAAAAA, 1, 200, 2);

        this.mainLightMesh.position.set(this.mainLightPosX, this.mainLightPosY, this.mainLightPosZ);
        this.mainLight.position.set(this.mainLightPosX, this.mainLightPosY, this.mainLightPosZ);

        this.mainLightMesh.name = "MainLightMesh";

        this.scene.add(this.mainLight);
        this.scene.add(this.mainLightMesh);
    }
}

export default LightingControl;