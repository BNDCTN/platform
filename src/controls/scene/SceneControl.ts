import * as THREE from 'three';
import LightingControl from '../lighting/LightingControl';
import LandscapeControl from '../landscape/LandscapeControl';
import CameraControl from '../camera/CameraControl';
import {detectCollisionCubes, vFreeFall, bodySpeedAfterTimeWithGravity} from '../../utils/helpers';

class SceneControl {

    private lightingControl: any;
    private landscapeControl: any;

    public drop = false;
    public ball: any;
    public hStart: any;
    public vBall: any;

    public fallTo: any;

    public goUp = false;

    public readonly scene = new THREE.Scene();
    public readonly cameraControl = new CameraControl(new THREE.Vector3(1.82, 0.75, 2.09));

    constructor() {
        this.lightingControl = new LightingControl(this.scene);
        this.landscapeControl = new LandscapeControl(this.scene);
        this.scene.add(new THREE.AmbientLight(0xFFFFFF));

        const ballGeo = new THREE.SphereGeometry(0.1, 32, 32);
        const ballMaterial = new THREE.MeshPhysicalMaterial({ color: 0x881111, clearcoat: 1 });
        this.ball = new THREE.Mesh(ballGeo, ballMaterial);
        this.ball.name = "Box";
        this.scene.add(this.ball);

        this.ball.position.set(0, 1, 0);

        (window as any).vFreeFall = vFreeFall;
    }

    public dropBox(h: number) {
        this.hStart = this.ball.position.y;
        this.drop = true;
        this.goUp = false;
        this.fallTo = this.ball.position.y - h;
        this.ball.translateY(-0.0000001);
    }

    public get fell() {
        return !detectCollisionCubes(this.ball, this.landscapeControl.platform);
    }

    public resetBall() {
        this.ball.position.y = this.hStart;
    }

    public tThen = 0;

    public tLeft = 0;

    public hFly = 0;

    public throwUp(h: number) {
        this.goUp = true;
    }

    public update(time: number) {
        if (this.drop) {
            if (this.ball.position.y <= this.fallTo) {
                this.goUp = true;
                this.drop = false;
                this.ball.position.y = this.fallTo;
                lastSpeed -= 0.01
                // console.log(lastSpeed)
            } else {
                const h = this.hStart - (this.ball.position.y - this.fallTo);
                const v = vFreeFall(h, this.fallTo) / 500;
                this.ball.translateY(-v * 10);
                if (v) {
                 lastSpeed = v;
                }
            }
        }

        const t = time - this.tThen;

        if (this.goUp) {
            const h = this.ball.position.y - this.fallTo;

            const v = bodySpeedAfterTimeWithGravity((this.hStart - this.ball.position.y) * 2, h) / 500;

            if (v > 0.0001) {
                this.ball.translateY(v * 10);

            } else {
                this.hStart = this.ball.position.y;
                this.goUp = false;
                this.dropBox(this.ball.position.y - 0.35);
                // lastSpeed -= 0.00002;
            }
        }

        this.cameraControl.update();

        this.tThen = time;
    }
}

var power = 50;
var lastSpeed = 0;

export default SceneControl;

(window as any).bodySpeedAfterTimeWithGravity = bodySpeedAfterTimeWithGravity;
