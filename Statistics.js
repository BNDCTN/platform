import { AsyncWorker } from "./AsyncWorker.js";

const DOM_OBJECT_CSS = {
    background: 'rgba(255, 255, 255, 0.05)',
    position  : 'absolute',
    padding   : '20px',
    height    : '94%',
    width     : '150px',
    color     : 'rgba(255, 255, 255, 0.5)',
    top       : '5px',
    right     : '5px'
}

const STATS_CSS = {
    position: 'relative',
    opacity : 0.7,
    float   : 'right'
};

export class Statistics {
    constructor() {
        if (Statistics.instance) return Statistics.instance;

        this.asyncWorker    = new AsyncWorker;
        this.domObject      = null;
        this.stats          = null;

        this._initDOMObject();

        Statistics.instance = this;
    }

    get DOMObject() {
        return this.asyncWorker.wait('domObject');
    }

    Refresh() {
        this.DOMObject.then(() => {
            this.stats.update();
        });
    }

    async _initDOMObject() {
        if (this.domObject) {
            return Promise.resolve(this.domObject);
        }
        const stats     = await this._initStats();
        const domObject = document.createElement('div');

        Object.assign(domObject.style, DOM_OBJECT_CSS);

        domObject.appendChild(stats);
        this.domObject = domObject;
        this.asyncWorker.resolve({ domObject });
        return Promise.resolve(domObject);
    }

    _initStats() {
        if (this.stats) {
            return Promise.resolve(this.stats);
        }
        return new Promise((resolve) => {
            let script = document.createElement('script');
            script.onload = () => { 
                this.stats = new Stats();
                Object.assign(this.stats.dom.style, STATS_CSS);
                resolve(this.stats.dom);
            };
            script.src='//mrdoob.github.io/stats.js/build/stats.min.js';
            document.head.appendChild(script);
        });
    }

}

Statistics.instance = null;