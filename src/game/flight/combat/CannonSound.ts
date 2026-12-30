const NOISE_SECONDS = 1;
/** The rotary cannon fires a hundred rounds a second: the ear hears a pitch, not shots. */
const FIRING_RATE_HZ = 100;
const BUZZ_LOWPASS_HZ = 1400;
const BLAST_BANDPASS_HZ = 900;
const BUZZ_GAIN = 0.5;
const BLAST_GAIN = 0.55;
const LOUDNESS = 0.5;
/** Fast enough to sound like a trigger, slow enough not to click. */
const ATTACK_SECONDS = 0.008;
const RELEASE_SECONDS = 0.05;

export default class CannonSound {
  private readonly output: GainNode;
  private readonly sources: AudioScheduledSourceNode[] = [];
  private firing = false;

  constructor(
    private readonly context: AudioContext,
    destination: AudioNode
  ) {
    this.output = context.createGain();
    this.output.gain.value = 0;
    this.output.connect(destination);

    const buzz = context.createOscillator();
    buzz.type = "sawtooth";
    buzz.frequency.value = FIRING_RATE_HZ;
    this.patch(buzz, "lowpass", BUZZ_LOWPASS_HZ, BUZZ_GAIN);

    const blast = context.createBufferSource();
    blast.buffer = whiteNoise(context);
    blast.loop = true;
    this.patch(blast, "bandpass", BLAST_BANDPASS_HZ, BLAST_GAIN);
  }

  public setFiring(firing: boolean): void {
    if (firing === this.firing) {
      return;
    }
    this.firing = firing;
    this.output.gain.setTargetAtTime(
      firing ? LOUDNESS : 0,
      this.context.currentTime,
      firing ? ATTACK_SECONDS : RELEASE_SECONDS
    );
  }

  public dispose(): void {
    this.sources.forEach((source) => source.stop());
    this.output.disconnect();
  }

  private patch(
    source: AudioScheduledSourceNode,
    filterType: BiquadFilterType,
    filterHz: number,
    gain: number
  ): void {
    const filter = this.context.createBiquadFilter();
    filter.type = filterType;
    filter.frequency.value = filterHz;
    const level = this.context.createGain();
    level.gain.value = gain;
    source.connect(filter).connect(level).connect(this.output);
    source.start();
    this.sources.push(source);
  }
}

function whiteNoise(context: AudioContext): AudioBuffer {
  const buffer = context.createBuffer(1, context.sampleRate * NOISE_SECONDS, context.sampleRate);
  const samples = buffer.getChannelData(0);
  for (let i = 0; i < samples.length; i += 1) {
    samples[i] = Math.random() * 2 - 1;
  }
  return buffer;
}
