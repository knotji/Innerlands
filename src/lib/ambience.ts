import type { Features } from "@/lib/land";

/*
 * The sound of the landscape, made in the browser from filtered noise and soft tones, so there is no
 * audio file to download or licence. Starts only when the traveller turns it on.
 */
type Voice = { gain: GainNode; level: (f: Features) => number };

export class Ambience {
  private context: AudioContext | null = null;
  private master!: GainNode;
  private voices: Voice[] = [];
  private features: Features = {};
  private birdTimer: ReturnType<typeof setTimeout> | undefined;

  set(features: Features) {
    this.features = features;
    if (!this.context) return;
    for (const { gain, level } of this.voices) {
      gain.gain.setTargetAtTime(level(features), this.context.currentTime, 1.2);
    }
  }

  async start() {
    if (!this.context) this.build();
    const context = this.context!;
    await context.resume();
    this.set(this.features);
    this.master.gain.cancelScheduledValues(context.currentTime);
    this.master.gain.setTargetAtTime(0.8, context.currentTime, 0.8);
    clearTimeout(this.birdTimer);
    this.sing();
  }

  stop() {
    clearTimeout(this.birdTimer);
    if (!this.context) return;
    const context = this.context;
    this.master.gain.cancelScheduledValues(context.currentTime);
    this.master.gain.setTargetAtTime(0, context.currentTime, 0.2);
  }

  dispose() {
    clearTimeout(this.birdTimer);
    void this.context?.close();
    this.context = null;
    this.voices = [];
  }

  private build() {
    const context = (this.context = new AudioContext());
    this.master = context.createGain();
    this.master.gain.value = 0;
    this.master.connect(context.destination);

    const noise = context.createBuffer(1, context.sampleRate * 4, context.sampleRate);
    const samples = noise.getChannelData(0);
    for (let i = 0, last = 0; i < samples.length; i++) {
      last = (last + 0.04 * (Math.random() * 2 - 1)) / 1.02;
      samples[i] = last * 2.4 + (Math.random() * 2 - 1) * 0.12;
    }

    // Noise through a filter, swelling slowly: the same recipe makes wind, waves, a stream and rain.
    const breathing = (
      type: BiquadFilterType,
      frequency: number,
      q: number,
      seconds: number,
      level: Voice["level"]
    ) => {
      const source = new AudioBufferSourceNode(context, {
        buffer: noise,
        loop: true,
        playbackRate: 0.9 + Math.random() * 0.2
      });
      const filter = new BiquadFilterNode(context, { type, frequency, Q: q });
      const swell = new GainNode(context, { gain: 0.65 });
      const depth = new GainNode(context, { gain: 0.35 });
      const slow = new OscillatorNode(context, { frequency: 1 / seconds });
      const gain = new GainNode(context, { gain: 0 });
      slow.connect(depth).connect(swell.gain);
      source.connect(filter).connect(swell).connect(gain).connect(this.master);
      source.start();
      slow.start();
      this.voices.push({ gain, level });
    };
    breathing(
      "lowpass",
      420,
      0.3,
      13,
      (f) => 0.1 + 0.3 * Math.max(f.wind ?? 0, f.mountain ?? 0, f.dunes ?? 0, f.snow ?? 0)
    );
    breathing("lowpass", 700, 0.4, 9, (f) => 0.55 * (f.sea ?? 0) * (1 - (f.ice ?? 0)));
    breathing("bandpass", 1100, 0.6, 5, (f) => 0.6 * (f.river ?? 0));
    breathing("highpass", 2600, 0.2, 17, (f) => 0.6 * (f.rain ?? 0));

    // A very quiet open chord underneath, so silence never feels empty.
    for (const [index, frequency] of [130.81, 196, 293.66].entries()) {
      const tone = new OscillatorNode(context, { frequency });
      const gain = new GainNode(context, { gain: 0 });
      tone.connect(gain).connect(this.master);
      tone.start();
      this.voices.push({ gain, level: () => 0.022 / (index + 1) });
    }
  }

  private sing() {
    const context = this.context;
    if (context && (this.features.birds ?? 0) > 0.3) {
      const pitch = 2200 + Math.random() * 1400;
      const notes = 2 + Math.floor(Math.random() * 3);
      for (let i = 0; i < notes; i++) {
        const at = context.currentTime + i * 0.17;
        const note = new OscillatorNode(context, { frequency: pitch });
        const gain = new GainNode(context, { gain: 0 });
        note.frequency.setValueAtTime(pitch, at);
        note.frequency.exponentialRampToValueAtTime(pitch * (i % 2 ? 0.82 : 1.2), at + 0.1);
        gain.gain.setValueAtTime(0, at);
        gain.gain.linearRampToValueAtTime(0.028, at + 0.03);
        gain.gain.exponentialRampToValueAtTime(0.0001, at + 0.14);
        note.connect(gain).connect(this.master);
        note.start(at);
        note.stop(at + 0.16);
      }
    }
    this.birdTimer = setTimeout(() => this.sing(), 2600 + Math.random() * 5000);
  }
}
