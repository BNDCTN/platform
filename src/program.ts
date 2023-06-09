import * as THREE from 'three';
import ViewManager from './ViewManager';
import RendererControl from './controls/renderer/RendererControl';

class Program {

    private viewManager = new ViewManager(document);
    private rendererControl = new RendererControl(new THREE.WebGLRenderer());
    private composer: any;

    constructor() {
        this.viewManager.onBodyLoad             = this.onViewBodyLoad;
        this.viewManager.onBodyClick            = this.onViewBodyClick;
        this.viewManager.onBodyResize           = this.onViewBodyResize;
        this.viewManager.onCameraVelocityChange = this.onCameraVelocityChange;
        this.viewManager.onCameraFlyModeChange  = this.onCameraFlyModeChange;
    }

    public main(): void {
        requestAnimationFrame(this.animate);
    }

    private onViewBodyLoad = (): void => {
        this.viewManager.attach(this.rendererControl.domElement);
    }

    private onViewBodyClick = (): void => {
        this.rendererControl.requestPointerLock();
    }

    private onViewBodyResize = (): void => {
        this.rendererControl.resize();
    }

    private onCameraVelocityChange = (velocity: number): void => {
        this.rendererControl.cameraVelocityUpdate(velocity);
    }

    private onCameraFlyModeChange = (enable: boolean): void => {
        this.rendererControl.cameraFlyModeUpdate(enable);
    }

    private animate = (time: number): void => {
        this.viewManager.statsBegin();

        this.rendererControl.update(time);

        this.viewManager.statsEnd();
        requestAnimationFrame(this.animate);
    }
}

export default Program;