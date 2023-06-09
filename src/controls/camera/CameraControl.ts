import * as THREE from 'three';
import SphereControl from './SphereControl';

class CameraControl extends SphereControl {

    private readonly fov    = 60;
    private readonly aspect = innerWidth / innerHeight;
    private readonly near   = 0.1;
    private readonly far    = 1000;

    protected keysPressed:       any = {};
    protected movementX:      number = 0;
    protected movementY:      number = 0;
    protected movTimeout:     number = 0;
    protected movClrTimeout:  number = 50;

    protected canMove:       boolean = true;

    public velocity:        number = 0.02;
    public altitude:        number = 0.75;
    public flyMode:        boolean = false;
    public camera: any;

    constructor(position: any = new THREE.Vector3()) {
        super(10, Math.PI / 2,  Math.PI + Math.PI / 3.7);
        this.camera = new THREE.PerspectiveCamera(this.fov, this.aspect, this.near, this.far);
        this.camera.position.set(position.x, position.y, position.z);
        this.lookAtSphericalCoords();
        addEventListener('mousemove', this.onMouseMoveEventHandler);
        addEventListener('keydown', this.onKeyDownEventHandler);
        addEventListener('keyup', this.onKeyUpEventHandler);
    }

    public moveForward = (value: number = this.velocity) : void => {
        if (this.flyMode) {
            this.camera.translateZ(-value);
            this.altitude = this.camera.position.y;
            return;
        }
        const { valueY, valueZ } = this.splitBetweenYZAxes(value);
        this.camera.translateY(valueY);
        this.camera.translateZ(-valueZ);
        this.camera.position.y = this.altitude;
    }

    public moveBackward = (value: number = this.velocity): void => {
        if (this.flyMode) {
            this.camera.translateZ(value);
            this.altitude = this.camera.position.y;
            return;
        }
        const { valueY, valueZ } = this.splitBetweenYZAxes(value);
        this.camera.translateY(-valueY);
        this.camera.translateZ(valueZ);
        this.camera.position.y = this.altitude;
    }

    public fall = (value: number = this.velocity)        : void => {
        this.camera.position.y -= value;
    }

    public moveLeft = (value: number = this.velocity)    : void => {
        this.camera.translateX(-value);
    }

    public moveRight = (value: number = this.velocity)   : void => {
        this.camera.translateX(value);
    }

    public lookUp = (value: number = this.velocity)      : void => {
        this.theta -= value;
        this.lookAtSphericalCoords();
    }

    public lookDown = (value: number = this.velocity)    : void => {
        this.theta += value;
        this.lookAtSphericalCoords();
    }

    public turnLeft = (value: number = this.velocity)    : void => {
        this.phi -= value;
        this.lookAtSphericalCoords();
    }

    public turnRight = (value: number = this.velocity)   : void => {
        this.phi += value;
        this.lookAtSphericalCoords(); 
    }

    private lookAtSphericalCoords = ()                   : void => {
        let { x, y, z } = this.getSphericalCoords(this.camera.position);
        this.camera.lookAt(x, y, z);
    }

    public update(): void {
        this.keysPressed['ArrowUp'   ] && this.lookUp();
        this.keysPressed['ArrowDown' ] && this.lookDown();
        this.keysPressed['ArrowLeft' ] && this.turnLeft();
        this.keysPressed['ArrowRight'] && this.turnRight();
        this.keysPressed['KeyW'      ] && this.moveForward();
        this.keysPressed['KeyS'      ] && this.moveBackward();
        this.keysPressed['KeyA'      ] && this.moveLeft();
        this.keysPressed['KeyD'      ] && this.moveRight();
        this.movementX < 0 && this.turnLeft(-this.movementX / 200);
        this.movementX > 0 && this.turnRight(this.movementX / 200);
        this.movementY < 0 && this.lookUp(-this.movementY / 200);
        this.movementY > 0 && this.lookDown(this.movementY / 200);
    }

    private onMouseMoveEventHandler = (event: MouseEvent) => {
        if (!document.pointerLockElement) {
            return;
        }
        clearTimeout(this.movTimeout);
        this.movTimeout = window.setTimeout(() => {
            this.movementX = 0;
            this.movementY = 0;
        }, this.movClrTimeout);
        this.movementX = event.movementX;
        this.movementY = event.movementY;
    }

    private onKeyDownEventHandler = (event: KeyboardEvent) => {
        this.keysPressed[event.code] = true;
    }

    private onKeyUpEventHandler = (event: KeyboardEvent) => {
        this.keysPressed[event.code] = false;
    }
    
    private splitBetweenYZAxes(value: number): { valueY: number, valueZ: number } {
        let mid = Math.PI / 2;
        let theta = this.theta;
        let valueY = (theta > mid) ? (value * (theta - mid) / mid) : (-value * ((mid - theta) / mid));
        let valueZ = (theta > mid) ? (value - valueY) : (value * (theta / mid));
        return {valueY, valueZ};
    }
}

export default CameraControl;