import * as THREE from "three";

const NOISE_LOOP_SECONDS = 2;
/** Each noise source reads the buffer from a different point, so the bands are not one signal. */
const NOISE_DECORRELATION_SECONDS = 0.37;

/**
 * Spool note. A sine kept low and quiet: it should read as the engine gaining
 * power under the roar, and a bright or loud tone turns the jet into a siren.
 */
const IDLE_SPOOL_HZ = 85;
const FULL_SPOOL_HZ = 100;
const FULL_SPOOL_GAIN = 0.09;

/**
 * Combustion is broadband and low; everything above this is filtered away.
 * The gains are large because the filter throws away most of the noise's power
 * - they are a mix balance measured after it, not a raw amplitude.
 */
const ROAR_LOWPASS_HZ = 520;
const IDLE_ROAR_GAIN = 0.16;
const FULL_ROAR_GAIN = 1;

/**
 * Exhaust hiss - the broadband rush that makes a turbojet sound like one, from
 * turbulent mixing behind the nozzle. It has to stay noise across a wide band:
 * a single frequency up here whistles, a band this wide reads as tearing air.
 * The band is capped at the top, or it turns into radio static.
 */
const IDLE_HISS_FLOOR_HZ = 900;
const FULL_HISS_FLOOR_HZ = 1500;
const HISS_CEILING_HZ = 4800;
/** One biquad rolls off too gently to keep the band out of static; two do. */
const HISS_CEILING_STAGES = 2;
const IDLE_HISS_GAIN = 0.02;
const FULL_HISS_GAIN = 0.24;

/** Airframe rush - a wide band low enough that it never whistles. */
const AIRFLOW_BANDPASS_HZ = 700;
const AIRFLOW_BANDWIDTH_Q = 0.5;
const FULL_AIRFLOW_GAIN = 0.35;
/** Airframe noise is at full strength by cruise speed. */
const AIRFLOW_REFERENCE_SPEED_MPS = 222;

/** Parameters glide to their target over this long; stepping them clicks. */
const SMOOTHING_SECONDS = 0.08;
/** Below this the change is inaudible, and rescheduling every frame is wasted work. */
const CONTROL_EPSILON = 0.002;

/**
 * A jet engine built from an oscillator and filtered noise rather than a
 * sample: spool note, combustion roar, exhaust hiss and airframe rush, each
 * driven by a flight value. Roar and hiss carry the sound between them; the
 * tone only colours it.
 */
export default class JetEngineSound {
  private readonly spool: OscillatorNode;
  private readonly spoolGain: GainNode;
  private readonly roarGain: GainNode;
  private readonly hissFloor: BiquadFilterNode;
  private readonly hissGain: GainNode;
  private readonly airflowGain: GainNode;
  private readonly sources: AudioScheduledSourceNode[] = [];
  private readonly nodes: AudioNode[] = [];
  private lastThrottle = -1;
  private lastRush = -1;

  constructor(
    private readonly context: AudioContext,
    destination: AudioNode
  ) {
    const noise = this.createNoiseBuffer();

    this.spoolGain = this.connect(context.createGain(), destination);
    this.spool = this.startOscillator(IDLE_SPOOL_HZ, this.spoolGain);

    this.roarGain = this.connect(context.createGain(), destination);
    const roarFilter = this.connect(context.createBiquadFilter(), this.roarGain);
    roarFilter.type = "lowpass";
    roarFilter.frequency.value = ROAR_LOWPASS_HZ;
    this.startNoise(noise, roarFilter);

    this.hissGain = this.connect(context.createGain(), destination);
    this.hissFloor = this.connect(context.createBiquadFilter(), this.buildHissCeiling(this.hissGain));
    this.hissFloor.type = "highpass";
    this.hissFloor.frequency.value = IDLE_HISS_FLOOR_HZ;
    this.startNoise(noise, this.hissFloor);

    this.airflowGain = this.connect(context.createGain(), destination);
    const airflowFilter = this.connect(context.createBiquadFilter(), this.airflowGain);
    airflowFilter.type = "bandpass";
    airflowFilter.frequency.value = AIRFLOW_BANDPASS_HZ;
    airflowFilter.Q.value = AIRFLOW_BANDWIDTH_Q;
    this.startNoise(noise, airflowFilter);

    this.spoolGain.gain.value = 0;
    this.roarGain.gain.value = IDLE_ROAR_GAIN;
    this.hissGain.gain.value = IDLE_HISS_GAIN;
    this.airflowGain.gain.value = 0;
  }

  public update(throttle: number, airspeedMps: number): void {
    const rush = Math.min(1, airspeedMps / AIRFLOW_REFERENCE_SPEED_MPS);
    if (
      Math.abs(throttle - this.lastThrottle) < CONTROL_EPSILON &&
      Math.abs(rush - this.lastRush) < CONTROL_EPSILON
    ) {
      return;
    }
    this.lastThrottle = throttle;
    this.lastRush = rush;

    this.glide(this.spool.frequency, THREE.MathUtils.lerp(IDLE_SPOOL_HZ, FULL_SPOOL_HZ, throttle));
    this.glide(this.spoolGain.gain, FULL_SPOOL_GAIN * throttle);
    this.glide(this.roarGain.gain, THREE.MathUtils.lerp(IDLE_ROAR_GAIN, FULL_ROAR_GAIN, throttle));
    // the exhaust brightens as well as loudens with power
    this.glide(this.hissFloor.frequency, THREE.MathUtils.lerp(IDLE_HISS_FLOOR_HZ, FULL_HISS_FLOOR_HZ, throttle));
    this.glide(this.hissGain.gain, THREE.MathUtils.lerp(IDLE_HISS_GAIN, FULL_HISS_GAIN, throttle));
    this.glide(this.airflowGain.gain, FULL_AIRFLOW_GAIN * rush);
  }

  public dispose(): void {
    this.sources.forEach((source) => source.stop());
    this.nodes.forEach((node) => node.disconnect());
    this.sources.length = 0;
    this.nodes.length = 0;
  }

  private buildHissCeiling(destination: AudioNode): AudioNode {
    let stage: AudioNode = destination;
    for (let i = 0; i < HISS_CEILING_STAGES; i += 1) {
      const filter = this.connect(this.context.createBiquadFilter(), stage);
      filter.type = "lowpass";
      filter.frequency.value = HISS_CEILING_HZ;
      stage = filter;
    }
    return stage;
  }

  private glide(parameter: AudioParam, value: number): void {
    parameter.setTargetAtTime(value, this.context.currentTime, SMOOTHING_SECONDS);
  }

  private connect<T extends AudioNode>(node: T, destination: AudioNode): T {
    node.connect(destination);
    this.nodes.push(node);
    return node;
  }

  private startOscillator(frequencyHz: number, destination: AudioNode): OscillatorNode {
    const oscillator = this.connect(this.context.createOscillator(), destination);
    oscillator.type = "sine";
    oscillator.frequency.value = frequencyHz;
    oscillator.start();
    this.sources.push(oscillator);
    return oscillator;
  }

  private startNoise(buffer: AudioBuffer, destination: AudioNode): void {
    const source = this.connect(this.context.createBufferSource(), destination);
    source.buffer = buffer;
    source.loop = true;
    source.start(0, (this.sources.length * NOISE_DECORRELATION_SECONDS) % NOISE_LOOP_SECONDS);
    this.sources.push(source);
  }

  private createNoiseBuffer(): AudioBuffer {
    const sampleCount = Math.floor(this.context.sampleRate * NOISE_LOOP_SECONDS);
    const buffer = this.context.createBuffer(1, sampleCount, this.context.sampleRate);
    const samples = buffer.getChannelData(0);
    for (let i = 0; i < sampleCount; i += 1) {
      samples[i] = Math.random() * 2 - 1;
    }
    return buffer;
  }
}
