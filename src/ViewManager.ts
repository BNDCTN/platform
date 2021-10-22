declare type EventHandler = Function | undefined;
declare type CameraVelocityChangeEventHandler = ((velocity: number) => void) | undefined;
declare type CameraFlyModeChangeEventHandler = ((enable: boolean) => void) | undefined;

class ViewManager {

    private head: HTMLHeadElement | undefined;
    private body: HTMLElement | undefined;

    private sight: HTMLElement | undefined;
    private stats: any;
    private devControls: HTMLElement | undefined;

    public onBodyLoad: EventHandler;
    public onBodyClick: EventHandler;
    public onBodyResize: EventHandler;
    public onCameraVelocityChange: CameraVelocityChangeEventHandler;
    public onCameraFlyModeChange: CameraFlyModeChangeEventHandler;

    constructor(private document: HTMLDocument) {
        this.head = document.head;
        this.body = document.body;
        this._init();
    }

    public attach(view: HTMLElement) {
        if (this.body) {
            this.body.appendChild(view);
        }
    }

    public statsBegin() {
        if (this.stats) {
            this.stats.begin();
        }
    }

    public statsEnd() {
        if (this.stats) {
            this.stats.end();
        }
    }

    private async _init() {
        // await this.includeScript('module', './js/components/html-slider/index.js');
        // await this.includeScript('module', './js/components/dev-controls/index.js');
        // await this.includeScript('text/javascript', '//mrdoob.github.io/stats.js/build/stats.min.js');
        this.attachSight();
        this.attachDevControls();
        // this.attachStats();
        if (this.body) {
            this.body.onload = this._onBodyLoad;
            this.body.onclick = this._onBodyClick;
            this.body.onresize = this._onBodyResize;
        }
    }

    private includeScript(type: string, src: string) {
        return new Promise((resolve, reject) => {
            if (!this.head) { 
                return reject(new Error('no <head> presented'));
            }
            const script = this.document.createElement('script');
            script.type = type;
            script.src = src;
            script.onload = resolve;
            this.head.appendChild(script);
        });
    }

    private attachDevControls() {
        return new Promise((resolve, reject) => {
            if (!this.body) {
                return reject(new Error('no <body> presented'));
            }
            this.devControls = this.document.createElement('dev-controls');
            this.devControls.addEventListener('CameraVelocityChange', this._onCameraVelocityChange);
            this.devControls.addEventListener('CameraFlyModeChange', this._onCameraFlyModeChange);
            this.devControls.onload = resolve;
            this.body.appendChild(this.devControls);
        });
    }

    private attachSight() {
        if (this.body) {
            this.sight = document.createElement('div');
            this.sight.className = 'sight';
            this.sight.innerHTML = '<span></span>';
            this.body.appendChild(this.sight);
        }
    }

    private async attachStats() {
        if (this.devControls) {
            // this.stats = new Stats();
            // if (this.devControls && this.devControls.shadowRoot) {
            //     let statsPlaceHolder = this.devControls.shadowRoot.querySelector('#stats');
            //     if (statsPlaceHolder) {
            //         this.stats.dom.style.position = 'relative';
            //         statsPlaceHolder.appendChild(this.stats.dom);
            //     }
            // }
            // this.stats.update();
        }
    }

    private _onBodyLoad = (event: Event): void => {
        if (this.onBodyLoad) {
            this.onBodyLoad();
        }
    }

    private _onBodyClick = (event: Event): void => {
        if (this.onBodyClick) {
            this.onBodyClick();
        }
    }

    private _onBodyResize = (event: Event): void => {
        if (this.onBodyResize) {
            this.onBodyResize();
        }
    }

    private _onCameraVelocityChange = (event: Event): void => {
        if (this.onCameraVelocityChange) {
            this.onCameraVelocityChange((event as CustomEvent).detail.value);  
        }
    }

    private _onCameraFlyModeChange = (event: Event): void => {
        if (this.onCameraFlyModeChange) {
            this.onCameraFlyModeChange((event as CustomEvent).detail.value);
        }
    }
}

export default ViewManager;