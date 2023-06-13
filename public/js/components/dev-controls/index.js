import { loadHTMLTemplate } from "../../helpers.js";

(async () => {
  const template = await loadHTMLTemplate(
    "./js/components/dev-controls/template.html"
  );

  class DevControls extends HTMLElement {
    constructor() {
      super();
      this._shadow = this.attachShadow({ mode: "open" });
      this._shadow.appendChild(template.content.cloneNode(true));

      this._camVelocitySliderRef = this._shadow.querySelector(
        "#camera > #velocity > html-slider"
      );
      this._camFlyModeCheckboxRef = this._shadow.querySelector(
        "#camera > #flyMode > input"
      );

      this._camVelocitySliderRef.addEventListener(
        "change",
        this._onCameraVelocitySliderChangeEventListener
      );
      this._camFlyModeCheckboxRef.addEventListener(
        "change",
        this._onCameraFlyModeCheckboxChangeEventListener
      );
      this.addEventListener("click", this._onClickEventListener);
    }

    get CamFlyModeCheckboxRef() {
      return this._camFlyModeCheckboxRef;
    }

    _onClickEventListener = (event) => {
      event.stopPropagation();
    };

    _onCameraVelocitySliderChangeEventListener = (event) => {
      const e = new CustomEvent("CameraVelocityChange", event);
      this.dispatchEvent(e);
    };

    _onCameraFlyModeCheckboxChangeEventListener = (event) => {
      const e = new CustomEvent("CameraFlyModeChange", {
        detail: { value: this._camFlyModeCheckboxRef.checked },
      });
      this.dispatchEvent(e);
    };
  }

  window.customElements.define("dev-controls", DevControls);
})();
