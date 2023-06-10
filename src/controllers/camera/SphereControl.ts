class SphereControl {
  private _radius: number = 0;
  private _theta: number = 0;
  private _phi: number = 0;
  protected phiMin: number = 0;
  protected phiMax: number = Math.PI * 2;
  protected thetaMin: number = 0;
  protected thetaMax: number = Math.PI;

  public set phi(value: number) {
    this._phi =
      value > this.phiMax
        ? this.phiMin
        : value < this.phiMin
        ? this.phiMax
        : value;
  }

  public get phi(): number {
    return this._phi;
  }

  public set theta(value: number) {
    this._theta =
      value > this.thetaMax
        ? this.thetaMax
        : value < this.thetaMin
        ? this.thetaMin
        : value;
  }

  public get theta(): number {
    return this._theta;
  }

  constructor(radius: number, theta: number, phi: number) {
    this._radius = radius;
    this._theta = theta;
    this._phi = phi;
  }

  public getSphericalCoords = (center: {
    x: number;
    y: number;
    z: number;
  }): { x: number; y: number; z: number } => {
    return {
      x: center.x + this._radius * Math.sin(this._theta) * Math.cos(this._phi),
      z: center.z + this._radius * Math.sin(this._theta) * Math.sin(this._phi),
      y: center.y + this._radius * Math.cos(this._theta),
    };
  };
}

export default SphereControl;
