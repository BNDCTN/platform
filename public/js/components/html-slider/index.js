import { loadHTMLTemplate } from "../../helpers.js";

(async () => {
    const template = await loadHTMLTemplate('./js/components/html-slider/template.html');

    class HTMLSlider extends HTMLElement {
        static get observedAttributes() {
            return ['value', 'range'];
        }
    
        constructor() {
            super();
            this._shadow = this.attachShadow({ mode: 'open' });
            this._shadow.appendChild(template.content.cloneNode(true));
    
            this._datalist  = this._shadow.querySelector('datalist');
            this._input     = this._shadow.querySelector('input');
            this._thumb     = this._shadow.querySelector('div');
        }
    
        set value(newValue) {
            this._input.value = this._getRangeValue(Number(newValue), Number(this._input.min), Number(this._input.max));
            this._setThumbPos();
            this.setAttribute('value', this.value);
        }
    
        get value() {
            return (this._input || {}).valueAsNumber;
        }
    
        set range(newValue) {
            this._input.max = this._getRangeValue(Number(newValue), 1);
            this._setPoints(this.range);
            this._setThumbPos();
            this.setAttribute('range', this.range);
        }
    
        get range() {
            return Number((this._input || {}).max);
        }
    
        attributeChangedCallback(name, oldValue, newValue) {
            if (oldValue != newValue) {
                this[name] = newValue;
                const event = new CustomEvent('change', { detail: { [name]: Number(newValue) }});
                this.dispatchEvent(event);
            }
        }
    
        connectedCallback() {
            if (this.isConnected) {
                this._setThumbPos(false);
                window.onresize = () => this._setThumbPos(false);
    
                this        .addEventListener('click',      this._onClickEventHandler);
                this        .addEventListener('change',     this._onChangeEventHandler);
                this._thumb .addEventListener('mousedown',  this._onMouseDownEventHandler);
                window      .addEventListener('mousemove',  this._onMouseMoveEventHandler);
                window      .addEventListener('mouseup',    this._onMouseUpEventHandler);
    
                const event = new CustomEvent('change', { detail: { 'value': this.value }});
                this.dispatchEvent(event);
            }
        }
    
        disconnectedCallback() {
            window.onresize = null;
            this        .removeEventListener('click',       this._onClickEventHandler);
            this        .removeEventListener('change',      this._onChangeEventHandler);
            this._thumb .removeEventListener('mousedown',   this._onMouseDownEventHandler);
            window      .removeEventListener('mousemove',   this._onMouseMoveEventHandler);
            window      .removeEventListener('mouseup',     this._onMouseUpEventHandler);
        }
    
        _onClickEventHandler = (event) => {
            this.value = this._getDynamicValue(event.offsetX);
        };
    
        _onChangeEventHandler = (event) => {
            [...this._datalist.children].forEach((item, i) => {
                item.classList[i <= this.value ? 'add' : 'remove']('option-active');
            });
        };
    
        _onMouseDownEventHandler = (event) =>  {
            this._thumb.move = true;
            this._thumb.classList.add('thumb-slave');
            this._thumb.style.marginLeft = `${event.clientX - 20}px`;
        };
    
        _onMouseMoveEventHandler = (event) => {
            if (this._thumb.move) {
                this.value = this._getDynamicValue(event.clientX);
                if (event.clientX > this._input.offsetLeft && event.clientX < this._input.offsetLeft + this._input.offsetWidth) {
                    this._thumb.style.marginLeft = `${event.clientX - 20}px`;
                }
            }
        };
    
        _onMouseUpEventHandler = (event) => {
            this.value = this._getDynamicValue(this._thumb.offsetLeft);
            this._thumb.classList.remove('thumb-slave');
            this._thumb.move = false;
        };
    
        _getDynamicValue(offsetX) {
            const optionsSorted = [...this._datalist.children].sort((a, b) => {
                const c = a.offsetWidth / 2;
                const diffA = Math.abs((a.offsetLeft - offsetX - c));
                const diffB = Math.abs((b.offsetLeft - offsetX - c));
                return diffA - diffB;
            });
            return (optionsSorted[0] || {}).value;
        }
    
        _getRangeValue(value, min, max = Number.MAX_SAFE_INTEGER) {
            if (value < min) {
                value = min;
            }
            if (max && value > max) {
                value = max;
            }
            return value;
        }
    
        _setPoints(newValue) {
            this._datalist.innerHTML = '';
            for (let i = 0; i <= newValue; i++) {
                const option = document.createElement('option');
                option.value = i;
                this._datalist.appendChild(option);
            }
        }
    
        _setThumbPos(transition = true, newValue = this.value) {
            if (((this._datalist || {}).children || {}).length) {
                transition || this._thumb.classList.add('thumb-slave');
                const target = [...this._datalist.children].find((item) => item.value == newValue);
                this._thumb.style.marginLeft = `${target.offsetLeft - this._thumb.offsetWidth / 2 - 7}px`;
                transition || setTimeout(() => this._thumb.classList.remove('thumb-slave'));
            }
        }
    }
    
    window.customElements.define('html-slider', HTMLSlider);

})();
