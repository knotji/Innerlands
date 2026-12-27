import { CALLS, LAYERS, type Call, type Layer, type Sounds } from "@/lib/sounds";

/*
 * The sound of the landscape, made in the browser from noise and soft tones, so there is no audio file
 * to download or licence. Starts only when the traveller turns it on. Each layer is built the first time
 * a scene needs it.
 */
const RATE = 32000;
const TAU = Math.PI * 2;
const some = (low: number, high: number) => low + Math.random() * (high - low);

// Mean seconds between calls when a call is at full strength.
const EVERY: Record<Call, number> = { bird: 5, owl: 13, drip: 2.6, ice: 8 };

export class Ambience {
  private context: AudioContext | null = null;
  private master!: GainNode;
  private echo!: AudioNode;
  private white!: AudioBuffer;
  private layers = new Map<Layer, GainNode>();
  private sounds: Sounds | null = null;
  private on = false;
  private timers = new Map<Call | "sleep", ReturnType<typeof setTimeout>>();

  set(sounds: Sounds) {
    this.sounds = sounds;
    const context = this.context;
    if (!context) return;
    for (const name of LAYERS) {
      let layer = this.layers.get(name);
      if (!layer) {
        if (sounds[name] < 0.01) continue;
        layer = new GainNode(context, { gain: 0 });
        layer.connect(this.master);
        this.make(name, layer);
        this.layers.set(name, layer);
      }
      layer.gain.setTargetAtTime(sounds[name], context.currentTime, 1.4);
    }
  }

  /** Resolves to whether the sound is really playing: phones may refuse to wake it. */
  async start() {
    this.on = true;
    this.quiet();
    try {
      // On an iPhone this keeps the sound playing with the ringer switch off.
      const session = (navigator as Navigator & { audioSession?: { type: string } }).audioSession;
      if (session) session.type = "playback";
    } catch {
      /* older phones: the ringer switch decides */
    }
    if (!this.context) {
      try {
        this.build();
      } catch {
        // The device may allow the context but refuse a node. Leave no half-built player for the next step.
        this.dispose();
        return false;
      }
    }
    const context = this.context!;
    await context.resume();
    // Turned off again, or left, while the browser was still waking up.
    if (!this.on || this.context !== context) return false;
    if (context.state !== "running") {
      this.on = false;
      return false;
    }
    if (this.sounds) this.set(this.sounds);
    this.master.gain.cancelScheduledValues(context.currentTime);
    this.master.gain.setTargetAtTime(1.6, context.currentTime, 0.8);
    this.quiet();
    for (const call of CALLS) this.wait(call, some(0.15, 0.6));
    return true;
  }

  stop() {
    this.on = false;
    this.quiet();
    const context = this.context;
    if (!context) return;
    this.master.gain.cancelScheduledValues(context.currentTime);
    this.master.gain.setTargetAtTime(0, context.currentTime, 0.2);
    this.timers.set(
      "sleep",
      setTimeout(() => void context.suspend(), 1500)
    );
  }

  /** Phones silence a page that was left; this brings the sound back on return. */
  wake() {
    if (this.on) void this.context?.resume();
  }

  dispose() {
    this.on = false;
    this.quiet();
    void this.context?.close().catch(() => {});
    this.context = null;
    this.layers.clear();
  }

  private quiet() {
    this.timers.forEach((timer) => clearTimeout(timer));
    this.timers.clear();
  }

  private build() {
    const context = (this.context = new AudioContext());
    // Evens out moments when several sounds meet, so nothing ever jumps out.
    const soft = new DynamicsCompressorNode(context, { threshold: -20, ratio: 4, attack: 0.01, release: 0.4 });
    this.master = new GainNode(context, { gain: 0 });
    this.master.connect(soft).connect(context.destination);
    this.white = this.loop(7, (data) => {
      for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    });
    // An echo must use the speaker's own rate, or the browser refuses it.
    const room = context.createBuffer(2, Math.round(context.sampleRate * 2.6), context.sampleRate);
    for (const side of [0, 1]) {
      const data = room.getChannelData(side);
      let last = 0;
      for (let i = 0; i < data.length; i++) {
        last += (Math.random() * 2 - 1 - last) * 0.35;
        data[i] = last * Math.exp((-i / data.length) * 6);
      }
    }
    const echo = new ConvolverNode(context, { buffer: room });
    echo.connect(this.master);
    this.echo = echo;
  }

  // ---- Building blocks ----

  private loop(seconds: number, fill: (data: Float32Array) => void, rate = RATE) {
    const buffer = this.context!.createBuffer(1, Math.round(seconds * rate), rate);
    fill(buffer.getChannelData(0));
    return buffer;
  }

  private play(buffer: AudioBuffer, level = 1) {
    const context = this.context!;
    const source = new AudioBufferSourceNode(context, { buffer, loop: true });
    source.start(0, Math.random() * buffer.duration);
    const gain = new GainNode(context, { gain: level });
    source.connect(gain);
    return gain;
  }

  private noise(type: BiquadFilterType, frequency: number, Q: number, level: number) {
    const filter = new BiquadFilterNode(this.context!, { type, frequency, Q });
    this.play(this.white, level).connect(filter);
    return filter;
  }

  /** A slow curve from 0 to 1 that turns a level, and if given a filter, up and down. */
  private moving(input: AudioNode, curve: (p: number) => number, seconds: number, filter?: AudioParam, by = 0) {
    const context = this.context!;
    const source = new AudioBufferSourceNode(context, {
      loop: true,
      buffer: this.loop(
        seconds,
        (data) => {
          // The curves are slow, so a point every 20 ms with straight lines between is plenty.
          const step = 160;
          for (let i = 0; i < data.length; i += step) {
            const from = curve(i / data.length);
            const to = curve(Math.min(1, (i + step) / data.length));
            for (let k = 0; k < step && i + k < data.length; k++) data[i + k] = from + ((to - from) * k) / step;
          }
        },
        8000
      )
    });
    const gain = new GainNode(context, { gain: 0 });
    source.connect(gain.gain);
    if (filter) source.connect(new GainNode(context, { gain: by })).connect(filter);
    source.start(0, Math.random() * seconds);
    input.connect(gain);
    return gain;
  }

  private side(pan: number, out: AudioNode) {
    const panner = new StereoPannerNode(this.context!, { pan });
    panner.connect(out);
    return panner;
  }

  /** Adds a short sound to a loop. It wraps around the end, so the loop has no seam. */
  private grain(data: Float32Array, at: number, seconds: number, wave: (t: number) => number) {
    const from = Math.floor(at * RATE);
    const length = Math.floor(seconds * RATE);
    for (let i = 0; i < length; i++) data[(from + i) % data.length] += wave(i / RATE);
  }

  // ---- The layers ----

  private make(name: Layer, out: GainNode) {
    const context = this.context!;
    // Whole numbers of turns per loop, so the gusts never jump.
    const gust = (floor: number) => {
      const [a, b, c] = [Math.random(), Math.random(), Math.random()];
      return (p: number) => {
        const s = 0.5 + 0.25 * Math.sin(TAU * (p + a)) + 0.16 * Math.sin(TAU * (3 * p + b)) + 0.09 * Math.sin(TAU * (7 * p + c));
        return floor + (1 - floor) * s * s * 1.4;
      };
    };

    switch (name) {
      case "wind": {
        const air = this.noise("lowpass", 260, 0.4, 0.3);
        this.moving(air, gust(0.25), 23, air.frequency, 330).connect(out);
        break;
      }
      case "howl":
        for (const [pan, frequency] of [
          [-0.5, 410],
          [0.5, 590]
        ]) {
          const air = this.noise("bandpass", frequency, 9, 0.42);
          this.moving(air, gust(0), 19 + pan * 5, air.frequency, 190).connect(this.side(pan, out));
        }
        break;
      case "leaves":
        for (const pan of [-0.6, 0.6])
          this.moving(this.noise("bandpass", 3300 + pan * 900, 0.6, 0.12), gust(0.12), 13 + pan * 4).connect(
            this.side(pan, out)
          );
        break;
      case "grass":
        this.moving(this.noise("bandpass", 1700, 0.5, 0.14), gust(0.15), 11).connect(out);
        break;
      case "waves": {
        // A wave gathers, breaks, then draws back over the sand.
        const wave = (p: number) => {
          const s = p < 0.34 ? (p / 0.34) ** 2.2 : Math.exp(-(p - 0.34) * 5.2) - 0.032 * ((p - 0.34) / 0.66);
          return 0.07 + 0.93 * s;
        };
        for (const [pan, seconds] of [
          [-0.4, 9.3],
          [0.4, 12.7]
        ]) {
          const water = this.noise("lowpass", 320, 0.2, 0.25);
          this.moving(water, wave, seconds, water.frequency, 1500).connect(this.side(pan, out));
        }
        break;
      }
      case "river": {
        this.moving(this.noise("bandpass", 750, 0.5, 0.13), gust(0.6), 9).connect(out);
        const bubbles = () =>
          this.loop(6.1, (data) => {
            for (let n = 0; n < 95; n++) {
              const from = some(380, 1150);
              const long = some(0.03, 0.09);
              const level = some(0.02, 0.085);
              this.grain(
                data,
                some(0, 6.1),
                long * 2,
                (t) => level * Math.min(1, t * 400) * Math.exp((-t / long) * 4) * Math.sin(TAU * from * (t + t * t * 5))
              );
            }
          });
        for (const pan of [-0.5, 0.5]) this.play(bubbles()).connect(this.side(pan, out));
        break;
      }
      case "rain":
        for (const pan of [-0.7, 0.7]) {
          const fall = new BiquadFilterNode(context, { type: "lowpass", frequency: 6500, Q: 0.2 });
          this.noise("highpass", 1300 + pan * 300, 0.2, 0.05).connect(fall);
          this.moving(fall, gust(0.7), 17 + pan * 4).connect(this.side(pan, out));
        }
        break;
      case "drops": {
        const drops = () =>
          this.loop(6.7, (data) => {
            for (let n = 0; n < 55; n++) {
              const pitch = some(900, 2600);
              const level = 0.09 * Math.random() ** 2 + 0.012;
              this.grain(
                data,
                some(0, 6.7),
                0.05,
                (t) => level * Math.min(1, t * 900) * Math.exp(-t * 110) * (Math.sin(TAU * pitch * t) + some(-0.5, 0.5))
              );
            }
          });
        for (const pan of [-0.6, 0.6]) this.play(drops()).connect(this.side(pan, out));
        break;
      }
      case "fire":
        this.moving(this.noise("bandpass", 420, 0.5, 0.1), gust(0.5), 7).connect(out);
        this.play(
          this.loop(7.9, (data) => {
            for (let n = 0; n < 34; n++) {
              const at = some(0, 7.9);
              for (let i = 0, count = 1 + Math.random() * 4; i < count; i++) {
                const level = 0.2 * Math.random() ** 2 + 0.02;
                const speed = some(180, 700);
                let last = 0;
                this.grain(data, at + some(0, 0.14), 0.025, (t) => {
                  last += (some(-1, 1) - last) * 0.5;
                  return level * Math.exp(-t * speed) * last * 2;
                });
              }
            }
          })
        ).connect(out);
        break;
      case "rumble":
        this.moving(this.noise("lowpass", 120, 0.5, 0.5), gust(0.35), 15).connect(out);
        // Small speakers cannot play the deep part, so part of it sits higher.
        this.moving(this.noise("bandpass", 230, 1.2, 0.26), gust(0.2), 11).connect(out);
        break;
      case "cave":
        this.moving(this.noise("bandpass", 170, 2.5, 0.5), gust(0.4), 21).connect(out);
        this.moving(this.noise("bandpass", 430, 7, 0.22), gust(0.1), 16).connect(out);
        break;
      case "crickets":
        for (const [pan, pitch, period, level] of [
          [-0.7, 4150, 1.15, 0.034],
          [0.55, 4520, 0.92, 0.024],
          [0.1, 3820, 1.61, 0.018]
        ]) {
          const chirps = this.loop(period * 6, (data) => {
            for (let n = 0; n < 6; n++) {
              if (Math.random() < 0.2) continue;
              for (let pulse = 0; pulse < 3; pulse++)
                this.grain(
                  data,
                  n * period + some(0, 0.05) + pulse * 0.052,
                  0.038,
                  (t) => level * Math.sin((Math.PI * t) / 0.038) ** 2 * Math.sin(TAU * pitch * t)
                );
            }
          });
          this.play(chirps).connect(this.side(pan, out));
        }
        break;
      case "insects":
        for (const [pan, pitch, seconds] of [
          [-0.6, 4900, 8],
          [0.6, 5600, 11]
        ]) {
          const trill = this.loop(1, (data) => {
            for (let i = 0; i < data.length; i++) {
              const t = i / RATE;
              data[i] = 0.06 * (0.5 + 0.5 * Math.sin(TAU * 38 * t)) ** 2 * Math.sin(TAU * pitch * t);
            }
          });
          this.moving(this.play(trill), gust(0), seconds).connect(this.side(pan, out));
        }
        break;
      // A very quiet open chord underneath, so silence never feels empty. It sinks lower after dark.
      case "day":
      case "night":
        for (const [index, frequency] of (name === "day" ? [196, 293.66, 440] : [130.81, 196, 233.08]).entries()) {
          const tone = new OscillatorNode(context, { frequency });
          this.moving(tone, gust(0.4), 14 + index * 5).connect(new GainNode(context, { gain: 0.007 / (index + 1) })).connect(out);
          tone.start();
        }
    }
  }

  // ---- Heard now and then ----

  private wait(call: Call, share = some(0.5, 1.5)) {
    this.timers.set(
      call,
      setTimeout(() => {
        const level = this.sounds?.[call] ?? 0;
        if (level > 0.05) this.call(call, level);
        this.wait(call);
      }, (EVERY[call] / Math.max(0.35, this.sounds?.[call] ?? 0)) * share * 1000)
    );
  }

  private call(call: Call, level: number) {
    const now = this.context!.currentTime + 0.05;
    const loud = Math.sqrt(level);
    const pan = some(-0.8, 0.8);
    if (call === "bird") {
      const pitch = some(1900, 3300);
      if (Math.random() < 0.5)
        for (let i = 0, count = some(2, 5); i < count; i++)
          this.note(now + i * 0.17, 0.13, pitch, pitch * (i % 2 ? 0.82 : 1.2), 0.05 * loud, pan, 0.25);
      else {
        // One long whistle, then a lower answer.
        this.note(now, 0.34, pitch * 0.9, pitch * 0.98, 0.042 * loud, pan, 0.4);
        this.note(now + 0.42, 0.26, pitch * 0.76, pitch * 0.7, 0.036 * loud, pan, 0.4);
      }
    } else if (call === "owl") {
      const pitch = some(330, 390);
      this.note(now, 0.24, pitch, pitch * 0.97, 0.05 * loud, pan, 0.6);
      this.note(now + 0.5, 0.6, pitch * 1.03, pitch * 0.92, 0.06 * loud, pan, 0.6);
    } else if (call === "drip") {
      const pitch = some(620, 1300);
      this.note(now, 0.07, pitch, pitch * 1.7, 0.09 * loud * some(0.5, 1), pan, 1.6);
    } else {
      // Ice settling: a small bell and its slightly untuned twin.
      const pitch = some(640, 1150);
      this.note(now, 1.6, pitch, pitch * 0.995, 0.02 * loud, pan, 1);
      this.note(now + 0.02, 1.1, pitch * 2.76, pitch * 2.74, 0.007 * loud, pan, 1);
    }
  }

  private note(at: number, seconds: number, from: number, to: number, level: number, pan: number, echo: number) {
    const context = this.context!;
    const tone = new OscillatorNode(context, { frequency: from });
    const gain = new GainNode(context, { gain: 0 });
    const place = this.side(pan, this.master);
    const far = new GainNode(context, { gain: echo });
    tone.frequency.setValueAtTime(from, at);
    tone.frequency.exponentialRampToValueAtTime(to, at + seconds);
    gain.gain.setValueAtTime(0, at);
    gain.gain.linearRampToValueAtTime(level, at + Math.min(0.06, seconds * 0.25));
    gain.gain.exponentialRampToValueAtTime(0.0001, at + seconds);
    tone.connect(gain).connect(place);
    gain.connect(far).connect(this.echo);
    tone.start(at);
    tone.stop(at + seconds + 0.02);
    tone.onended = () => {
      place.disconnect();
      far.disconnect();
    };
  }
}
