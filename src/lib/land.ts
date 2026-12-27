import type { NatureWorldId } from "@/types/quiz";

/*
 * The landscape, painted in code. Every feature is a weight from 0 to 1, so an answer fades its part of
 * the world into view. Runs in the browser and on the server (share images), so it touches no DOM.
 */
export type Feature =
  | "forest"
  | "jungle"
  | "meadow"
  | "flowers"
  | "dunes"
  | "sea"
  | "ice"
  | "mountain"
  | "volcano"
  | "cave"
  | "river"
  | "path"
  | "birds"
  | "wind"
  | "cloud"
  | "mist"
  | "rain"
  | "snow"
  | "embers"
  | "stars"
  | "moon"
  | "sun"
  | "cabin"
  | "glass"
  | "stilt"
  | "hut";
export type Features = Partial<Record<Feature, number>>;
type Ctx = CanvasRenderingContext2D;
type Rgb = number[];
type Palette = Rgb[];

const hex = (h: string): Rgb => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
const mix = (a: Rgb, b: Rgb, t: number): Rgb => a.map((v, i) => v + (b[i] - v) * t);
const css = (c: Rgb, a = 1) => `rgba(${c.map((v) => v | 0).join()},${a})`;
const rnd = (n: number) => {
  const s = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return s - Math.floor(s);
};
const noise = (x: number) => {
  const i = Math.floor(x),
    f = x - i,
    u = f * f * (3 - 2 * f);
  return rnd(i) * (1 - u) + rnd(i + 1) * u;
};
const lin = (x: number) => {
  const i = Math.floor(x),
    f = x - i;
  return rnd(i) * (1 - f) + rnd(i + 1) * f;
};
const peaks = (x: number) => lin(x) * 0.66 + lin(x * 2.7 + 5) * 0.22 + lin(x * 6.1 + 13) * 0.12;
const fbm = (x: number) => noise(x) * 0.55 + noise(x * 2.1 + 9) * 0.28 + noise(x * 4.3 + 31) * 0.17;

// Each palette runs sky top, sky middle, horizon, near ground.
const PALETTE = Object.fromEntries(
  Object.entries({
    dawn: ["#2b3d45", "#5f7678", "#b9b7a4", "#15211f"],
    mist: ["#3b5153", "#8a9f9b", "#cfd6cd", "#16241f"],
    sun: ["#3d6271", "#c3a077", "#f6dca6", "#27331f"],
    rain: ["#2b3942", "#5a6f75", "#9dada8", "#12201d"],
    stars: ["#0d1532", "#2f3463", "#7d6a8c", "#0b101f"],
    "mist-forest": ["#3b5153", "#8a9f9b", "#cfd6cd", "#16241f"],
    "morning-meadow": ["#3d6271", "#c3a077", "#f6dca6", "#27381f"],
    "clouded-sea": ["#37454f", "#73858c", "#b9c2bf", "#13232b"],
    "mountain-wind": ["#2f4a63", "#7f9db0", "#d9dcd3", "#1b2a35"],
    "rain-garden": ["#33474a", "#6f8a80", "#b7c4a9", "#15281e"],
    "river-valley": ["#31535a", "#86a79c", "#dfe0c0", "#183029"],
    "desert-stars": ["#0d1532", "#3a3560", "#b0776a", "#33201f"],
    "tropical-rainforest": ["#1f4a44", "#5f9077", "#cfd9a2", "#0b2318"],
    "frozen-lake": ["#2f5168", "#9dbccb", "#eaf1f0", "#24404f"],
    "twilight-valley": ["#251d48", "#7d4a78", "#f0a184", "#180f2a"],
    "volcanic-island": ["#21141c", "#6a2c2a", "#e0703a", "#140b0d"],
    "deep-cave": ["#060d16", "#12304a", "#3f8fa6", "#04080d"]
  }).map(([name, colours]: [string, string[]]) => [name, colours.map(hex)])
) as Record<string, Palette>;

// The walk takes one day. The questions already speak of morning, dusk and night, so the sky keeps up with them.
const DAY: Palette[] = [
  ["#33475c", "#8b8796", "#f3c6a0", "#1c2a2a"],
  ["#3c6b7e", "#93b7b3", "#fbe0ae", "#20362b"],
  ["#2f6685", "#7ba6b3", "#ecebcb", "#1f3d30"],
  ["#374c6b", "#b9837a", "#ffc987", "#2a2a2a"],
  ["#1a2148", "#5f4c7e", "#e8937f", "#141828"]
].map((colours) => colours.map(hex));
// Across, height above the horizon, and strength of the sun at each of those times.
const SUN = [
  [0.2, -4, 0.45],
  [0.24, 58, 0.9],
  [0.5, 112, 0.8],
  [0.76, 30, 1],
  [0.86, -14, 0.5]
];
const AT_REST = [0.7, 34, 1];
const PLACE: Record<string, string> = {
  "awakening-forest": "mist-forest",
  "awakening-meadow": "morning-meadow",
  "awakening-sea": "clouded-sea",
  "awakening-mountain": "mountain-wind"
};

// What each world is made of on arrival. The shelter always comes from the traveller's own answer.
const WORLD: Record<NatureWorldId, Features> = {
  "mist-forest": { forest: 1, mist: 1 },
  "morning-meadow": { meadow: 1, sun: 1, birds: 0.7 },
  "clouded-sea": { sea: 1, cloud: 1, birds: 0.5 },
  "mountain-wind": { mountain: 1, wind: 1, cloud: 0.5 },
  "rain-garden": { meadow: 0.6, flowers: 1, rain: 1, mist: 0.4 },
  "river-valley": { mountain: 0.55, river: 1, forest: 0.4 },
  "desert-stars": { dunes: 1, stars: 1, moon: 1 },
  "tropical-rainforest": { jungle: 1, rain: 0.6, mist: 0.5, birds: 0.6 },
  "frozen-lake": { sea: 1, ice: 1, mountain: 0.6, snow: 1 },
  "twilight-valley": { mountain: 0.4, meadow: 0.6, stars: 0.6, river: 0.5 },
  "volcanic-island": { sea: 1, volcano: 1, embers: 1 },
  "deep-cave": { cave: 1, sea: 0.8, embers: 0.8 }
};

const CHOICE: Record<string, Features> = {
  "awakening-forest": { forest: 1 },
  "awakening-meadow": { meadow: 1 },
  "awakening-sea": { sea: 1 },
  "awakening-mountain": { mountain: 1 },
  "sound-water": { river: 1 },
  "sound-leaves": { rain: 0.45, flowers: 0.7 },
  "sound-birds": { birds: 1 },
  "sound-silence": { moon: 1 },
  "crossroad-light": { path: 1 },
  "crossroad-height": { mountain: 0.8 },
  "crossroad-depth": { mist: 0.7 },
  "crossroad-current": { wind: 1 },
  "shelter-cabin": { cabin: 1 },
  "shelter-garden": { glass: 1 },
  "shelter-shore": { stilt: 1 },
  "shelter-canopy": { hut: 1 },
  "tired-mist": { mist: 1 },
  "tired-sun": { sun: 1 },
  "tired-rain": { rain: 1 },
  "tired-stars": { stars: 1, moon: 1 }
};

// Answers that cannot exist in a world are left out on arrival; everything else the traveller chose stays.
const CLASH: Partial<Record<NatureWorldId, Feature[]>> = {
  "desert-stars": ["river", "rain", "mist", "sun", "flowers", "mountain"],
  "deep-cave": ["rain", "mist", "sun", "stars", "moon", "birds", "wind", "mountain", "flowers", "path"],
  "volcanic-island": ["flowers", "mountain", "mist", "sun"],
  "twilight-valley": ["sun", "rain"],
  "frozen-lake": ["rain", "flowers", "sun"],
  "clouded-sea": ["sun", "mountain", "flowers"],
  "mist-forest": ["sun"],
  "rain-garden": ["sun", "moon"],
  "morning-meadow": ["stars", "moon", "rain"],
  "tropical-rainforest": ["mountain", "moon"]
};

const SKY: Record<string, string> = {
  "tired-mist": "mist",
  "tired-sun": "sun",
  "tired-rain": "rain",
  "tired-stars": "stars"
};
const OWN_LIGHT: NatureWorldId[] = [
  "desert-stars",
  "deep-cave",
  "volcanic-island",
  "twilight-valley",
  "morning-meadow"
];

export function featuresFor(choiceIds: string[], world?: NatureWorldId): Features {
  const features: Features = {};
  const add = (more: Features) => {
    for (const [name, weight] of Object.entries(more) as [Feature, number][])
      features[name] = Math.max(features[name] ?? 0, weight);
  };
  choiceIds.forEach((id) => {
    if (!world || !id.startsWith("awakening")) add(CHOICE[id] ?? {});
  });
  if (world) {
    CLASH[world]?.forEach((name) => delete features[name]);
    add(WORLD[world]);
  }
  return features;
}

function paletteFor(choiceIds: string[], world?: NatureWorldId): Palette {
  const sky = PALETTE[SKY[choiceIds.find((id) => id in SKY) ?? ""]];
  const own = world && PALETTE[world];
  if (own && sky) return own.map((colour, i) => mix(colour, sky[i], OWN_LIGHT.includes(world) ? 0.1 : 0.42));
  if (own || sky) return (own ?? sky)!;
  const now = DAY[Math.min(choiceIds.length, DAY.length - 1)];
  const place = PALETTE[PLACE[choiceIds[0]] ?? ""];
  return place ? now.map((colour, i) => mix(colour, place[i], i === 3 ? 0.4 : 0.22)) : now;
}

/** The colour the bottom of the picture ends in, so the page below can continue it. */
export const groundColourFor = (choiceIds: string[], world?: NatureWorldId) =>
  css(mix(paletteFor(choiceIds, world)[3], [0, 0, 0], 0.2));

/** How far down the sky shade stays dark when no words reach lower, as a share of the canvas. */
export const SHADE = 0.2856;
const SHADE_FADE = 0.1344;

/** Fills RGBA pixels with film grain. */
export function paintGrain(data: Uint8ClampedArray) {
  for (let i = 0; i < data.length; i += 4) {
    data[i] = data[i + 1] = data[i + 2] = rnd(i) * 255;
    data[i + 3] = 11;
  }
}

export class Land {
  still = false;
  grain: CanvasImageSource | null = null;
  /** Height of the near ground, as a share of the canvas. Screens raise it so text never covers the traveller. */
  front = 0.615;
  frontTo = 0.615;
  /** How far down the words reach, as a share of the canvas. Short screens lower it so the shade follows them. */
  shade = SHADE;
  shadeTo = SHADE;
  /** 0 to 1. The lights swell with it while the traveller breathes. */
  breath = 0;
  private now: Features = {};
  private to: Features = {};
  private palette = PALETTE.dawn;
  private paletteTo = PALETTE.dawn;
  private sun = SUN[0];
  private sunTo = SUN[0];
  private dark = 0.3;
  private darkTo = 0.3;
  private walk = 0.16;
  private walkTo = 0.16;

  set(choiceIds: string[], world?: NatureWorldId) {
    this.to = featuresFor(choiceIds, world);
    this.paletteTo = paletteFor(choiceIds, world);
    const walking = !world && choiceIds.length < SUN.length && !choiceIds.some((id) => id in SKY);
    this.sunTo = walking ? SUN[choiceIds.length] : AT_REST;
    this.darkTo = walking ? [0.3, 0, 0, 0.35, 0.85][choiceIds.length] : this.to.sun ? 0.1 : 1;
    if (walking) this.to.sun = Math.max(this.to.sun ?? 0, this.sunTo[2]);
    this.walkTo = world ? 0.585 : 0.16 + choiceIds.length * 0.085;
  }

  /** Jump to the target without fading. */
  snap() {
    this.now = { ...this.to };
    this.palette = this.paletteTo;
    this.sun = this.sunTo;
    this.dark = this.darkTo;
    this.walk = this.walkTo;
    this.front = this.frontTo;
    this.shade = this.shadeTo;
  }

  step(dt: number) {
    const k = this.still ? 1 : 1 - Math.exp(-dt * 1.7);
    for (const name of new Set([...Object.keys(this.now), ...Object.keys(this.to)]) as Set<Feature>) {
      const from = this.now[name] ?? 0;
      this.now[name] = from + ((this.to[name] ?? 0) - from) * k;
    }
    this.palette = this.palette.map((colour, i) => mix(colour, this.paletteTo[i], k));
    this.sun = this.sun.map((value, i) => value + (this.sunTo[i] - value) * k);
    this.dark += (this.darkTo - this.dark) * k;
    this.walk += (this.walkTo - this.walk) * (this.still ? 1 : k * 0.7);
    this.front += (this.frontTo - this.front) * k;
    this.shade += (this.shadeTo - this.shade) * k;
  }

  /** What stands right beside the viewer: dark and large, thick at the sides, so the middle stays open. */
  private close(x: Ctx, W: number, H: number, T: number, u: number) {
    const S = (k: Feature) => this.now[k] ?? 0,
      near = this.palette[3],
      dark = css(mix(near, [0, 0, 0], 0.55)),
      wood = Math.max(0, Math.max(S("forest"), S("jungle")) * 2 - 1),
      stone = Math.max(S("mountain") * 0.8, S("volcano"), S("cave"), S("ice") * 0.7),
      grass = 1 - 0.65 * Math.max(stone, S("dunes"));
    x.fillStyle = dark;
    if (wood > 0.02)
      for (const [at, wide, lean] of [
        [-0.01, 15, 5],
        [1.0, 19, -7]
      ]) {
        const cx = W * at + (at < 0.5 ? -1 : 1) * 60 * u * (1 - wood);
        x.beginPath();
        x.moveTo(cx - wide * u, H);
        x.quadraticCurveTo(cx - wide * 0.6 * u, H * 0.6, cx + (lean - wide * 0.45) * u, -4);
        x.lineTo(cx + (lean + wide * 0.45) * u, -4);
        x.quadraticCurveTo(cx + wide * 0.6 * u, H * 0.6, cx + wide * u, H);
        x.fill();
        const inward = at < 0.5 ? 1 : -1,
          sway = (n: number) => Math.sin(T * 0.6 + n * 1.3 + at * 4) * 2.4 * u;
        if (S("forest") >= S("jungle"))
          // Pine boughs: one hanging arm each, ragged underneath.
          for (let b = 0; b < 4; b++) {
            const y = H * (0.27 + b * 0.085 + rnd(b + at * 9 + 3) * 0.03),
              long = (44 + rnd(b + at * 5) * 34) * u * wood,
              dip = 8 * u + sway(b),
              arm = (p: number) => y + dip * p * p;
            x.beginPath();
            x.moveTo(cx, y - 3 * u);
            // Short needles on both sides, all pointing to the tip.
            for (const under of [-1, 1])
              for (let k = 0; k <= 12; k++) {
                const p = (under < 0 ? k : 12 - k) / 12,
                  full = Math.sin(Math.min(1, p * 1.5 + 0.35) * Math.PI) * 0.6 + 0.4,
                  out = under * (under < 0 ? 6 : 10) * full * u;
                x.lineTo(cx + inward * long * p, arm(p) + under * 1.4 * u);
                x.lineTo(cx + inward * (long * p + 8 * u), arm(p) + out);
              }
            x.fill();
          }
        else
          // Broad leaves leaning in from the side.
          for (let b = 0; b < 6; b++) {
            const y = H * (0.24 + b * 0.07 + rnd(b + at * 9 + 3) * 0.03),
              long = (46 + rnd(b + at * 5 + 2) * 34) * u * wood,
              turn = 0.15 + rnd(b + at * 3) * 0.75 + sway(b) / (60 * u),
              tx = cx + inward * long * Math.cos(turn),
              ty = y + long * Math.sin(turn),
              px = -Math.sin(turn) * long * 0.3 * inward,
              py = Math.cos(turn) * long * 0.3,
              mx = cx + inward * long * 0.42 * Math.cos(turn),
              my = y + long * 0.42 * Math.sin(turn);
            x.beginPath();
            x.moveTo(cx, y);
            x.quadraticCurveTo(mx - px * 1.2, my - py * 1.2, tx, ty);
            x.quadraticCurveTo(mx + px, my + py, cx, y);
            x.fill();
          }
      }
    if (stone > 0.02)
      for (let i = 0; i < 7; i++) {
        const left = i % 2 === 0,
          far = Math.floor(i / 2) * 0.085,
          cx = W * (left ? far - 0.01 : 1.01 - far),
          h = (92 - i * 11 + rnd(i + 4) * 22) * u * stone,
          w = (38 + rnd(i + 7) * 22) * u;
        x.beginPath();
        x.moveTo(cx - w, H + 2);
        x.lineTo(cx - w * 0.62, H - h * 0.58);
        x.lineTo(cx - w * 0.1, H - h);
        x.lineTo(cx + w * 0.42, H - h * 0.72);
        x.lineTo(cx + w, H + 2);
        x.fill();
      }
    x.strokeStyle = dark;
    x.lineCap = "round";
    for (let i = 0; i < 120; i++) {
      const r = rnd(i + 610),
        side = i % 2 ? r * r * 0.5 : 1 - r * r * 0.5,
        edge = Math.abs(side - 0.5) * 2,
        h = (16 + 96 * edge ** 2.4 * (0.5 + 0.5 * rnd(i + 640))) * u * grass,
        gx = side * W,
        bend = ((side < 0.5 ? 1 : -1) * (5 + rnd(i + 660) * 16) + Math.sin(T * 0.9 + i) * 3) * u;
      x.lineWidth = (1.1 + edge * 1.7) * u;
      x.beginPath();
      x.moveTo(gx, H + 2);
      x.quadraticCurveTo(gx, H - h * 0.6, gx + bend, H - h);
      x.stroke();
    }
    x.lineCap = "butt";
    // Fireflies come out as it gets dark, and keep to the sides, away from the words.
    const lit = this.dark * (1 - Math.max(S("ice"), S("rain") * 0.8, S("cave")));
    if (lit > 0.05)
      for (let i = 0; i < 12; i++) {
        const side = rnd(i + 710) * 0.2,
          px = (i % 2 ? side : 1 - side) * W + Math.sin(T * 0.35 + i * 2) * 12 * u,
          py = H * (this.front + 0.06 + rnd(i + 730) * (0.9 - this.front)) + Math.cos(T * 0.28 + i) * 9 * u,
          a = lit * (0.35 + 0.65 * Math.max(0, Math.sin(T * 0.8 + i * 1.7 + 1))),
          q = x.createRadialGradient(px, py, 0, px, py, 7 * u);
        q.addColorStop(0, `rgba(255,222,140,${a})`);
        q.addColorStop(0.25, `rgba(255,205,128,${a * 0.45})`);
        q.addColorStop(1, "rgba(255,205,128,0)");
        x.fillStyle = q;
        x.fillRect(px - 7 * u, py - 7 * u, 14 * u, 14 * u);
      }
  }

  draw(x: Ctx, W: number, H: number, time: number) {
    // During a route change the canvas can have no layout box for a frame.
    if (W <= 0 || H <= 0) return;
    const S = (k: Feature) => this.now[k] ?? 0,
      T = this.still ? 0 : time,
      u = Math.min(W, 620, H * 0.75) / 375,
      F0 = this.front,
      air = 1 + 0.9 * this.breath;
    const [top, mid, hor, near] = this.palette,
      hy = H * (F0 - 0.155),
      tone = (t: number) => css(mix(hor, near, t));
    let g = x.createLinearGradient(0, 0, 0, hy * 1.12);
    g.addColorStop(0, css(top));
    g.addColorStop(0.62, css(mid));
    g.addColorStop(1, css(hor));
    x.fillStyle = g;
    x.fillRect(0, 0, W, H);
    const shape = (f: (i: number) => number, fill: string, step = 5) => {
      x.beginPath();
      x.moveTo(0, H);
      for (let i = 0; i <= W + step; i += step) x.lineTo(i, f(i));
      x.lineTo(W, H);
      x.closePath();
      x.fillStyle = fill;
      x.fill();
    };
    const glow = (cx: number, cy: number, r: number, c: Rgb, a: number) => {
      const q = x.createRadialGradient(cx, cy, 0, cx, cy, r);
      q.addColorStop(0, css(c, a));
      q.addColorStop(1, css(c, 0));
      x.fillStyle = q;
      x.fillRect(cx - r, cy - r, r * 2, r * 2);
    };

    if (S("stars") > 0.02)
      for (let i = 0; i < 150; i++) {
        const a = S("stars") * (0.25 + 0.75 * rnd(i + 5)) * (0.7 + 0.3 * Math.sin(T * (1 + rnd(i)) + i));
        x.fillStyle = `rgba(255,246,226,${a})`;
        const r = 0.5 + rnd(i + 90) * 1.1;
        x.beginPath();
        x.arc(rnd(i) * W, rnd(i + 400) * hy * 0.95, r, 0, 7);
        x.fill();
      }
    if (S("moon") > 0.02) {
      glow(W * 0.8, hy - H * 0.16, 90 * u, [240, 236, 220], 0.28 * S("moon") * this.dark);
      x.fillStyle = `rgba(244,240,226,${S("moon") * (0.4 + 0.52 * this.dark)})`;
      x.beginPath();
      x.arc(W * 0.8, hy - H * 0.16, 11 * u, 0, 7);
      x.fill();
    }
    if (S("sun") > 0.02) {
      const [across, height] = this.sun,
        // Never behind the words, which take the top third on short screens.
        sunY = Math.max(hy - height * u, Math.min(hy, H * 0.33 + 19 * u));
      glow(W * across, sunY, 230 * u, [255, 226, 160], 0.75 * S("sun"));
      x.fillStyle = `rgba(255,244,214,${S("sun")})`;
      x.beginPath();
      x.arc(W * across, sunY, 19 * u, 0, 7);
      x.fill();
    }
    const bands = (n: number, y0: number, y1: number, c: Rgb, a: number, sp: number) => {
      for (let i = 0; i < n; i++) {
        const w = W * (0.7 + rnd(i + 3) * 0.7),
          h = (14 + rnd(i + 8) * 30) * u,
          y = y0 + (y1 - y0) * rnd(i + 21),
          cx = ((rnd(i + 44) * W * 2 + T * sp * (4 + rnd(i) * 8)) % (W * 2)) - W * 0.5;
        x.save();
        x.translate(cx, y);
        x.scale(w / h / 2, 1);
        const q = x.createRadialGradient(0, 0, 0, 0, 0, h);
        q.addColorStop(0, css(c, a));
        q.addColorStop(1, css(c, 0));
        x.fillStyle = q;
        x.fillRect(-h, -h, h * 2, h * 2);
        x.restore();
      }
    };
    if (S("cloud") > 0.02) bands(9, H * 0.16, hy * 0.9, mix(hor, [255, 255, 255], 0.25), 0.34 * S("cloud"), 1);

    const M = S("mountain"),
      sea = S("sea"),
      dunes = S("dunes"),
      low = 1 - 0.75 * Math.max(sea * (1 - S("ice")), dunes);
    for (let l = 0; l < 3; l++) {
      const amp = (26 + 105 * M * (1 - l * 0.2)) * u * low,
        fr = (0.0045 + l * 0.003) / u;
      shape(
        (i) => {
          const n = fbm(i * fr + l * 17 + 3),
            sharp = peaks(i * fr * 2.1 + l * 23 + 1.4);
          return hy + (l * 15 - 4) * u - amp * (n * (1 - M) + sharp * M) - 6 * u;
        },
        tone(0.16 + l * 0.15)
      );
      if (l < 2) bands(3, hy - 14 * u, hy + 12 * u, hor, 0.2 + 0.35 * S("mist"), 0.5);
    }

    if (S("volcano") > 0.02) {
      const a = S("volcano"),
        cx = W * 0.36,
        ht = 190 * u * a,
        by = hy + 8 * u;
      glow(cx, by - ht, 120 * u, [255, 122, 56], 0.55 * a);
      x.fillStyle = tone(0.82);
      x.beginPath();
      x.moveTo(cx - 170 * u, by);
      x.quadraticCurveTo(cx - 50 * u, by - ht * 0.45, cx - 17 * u, by - ht);
      x.lineTo(cx - 6 * u, by - ht + 6 * u);
      x.lineTo(cx + 15 * u, by - ht + 1);
      x.quadraticCurveTo(cx + 56 * u, by - ht * 0.4, cx + 180 * u, by);
      x.fill();
      x.strokeStyle = `rgba(255,150,70,${0.85 * a})`;
      x.lineWidth = 2.2 * u;
      x.beginPath();
      x.moveTo(cx - 3 * u, by - ht + 5 * u);
      x.bezierCurveTo(cx + 12 * u, by - ht * 0.75, cx - 12 * u, by - ht * 0.55, cx + 12 * u, by - ht * 0.28);
      x.stroke();
    }

    const midY = (i: number) =>
      hy +
      (30 + 20 * Math.sin((i / W) * 3.1 + 0.6) - 20 * fbm((i * 0.008) / u + 50)) * u -
      dunes * 16 * u * Math.sin((i / W) * 4.4);
    const frontY = (i: number) => H * F0 + (-22 * fbm((i * 0.009) / u + 80) + 10 * Math.sin((i / W) * 2.6 + 2)) * u;
    const pine = (cx: number, by: number, h: number, col: string) => {
      x.fillStyle = col;
      x.beginPath();
      x.moveTo(cx, by - h);
      for (let k = 1; k <= 5; k++) {
        const yy = by - h + h * 0.19 * k,
          ww = h * 0.062 * k;
        x.lineTo(cx + ww, yy);
        x.lineTo(cx + ww * 0.5, yy - h * 0.02);
      }
      x.lineTo(cx + h * 0.02, by);
      x.lineTo(cx - h * 0.02, by);
      for (let k = 5; k >= 1; k--) {
        const yy = by - h + h * 0.19 * k,
          ww = h * 0.062 * k;
        x.lineTo(cx - ww * 0.5, yy - h * 0.02);
        x.lineTo(cx - ww, yy);
      }
      x.fill();
    };
    const broad = (cx: number, by: number, h: number, col: string, sd: number) => {
      x.fillStyle = col;
      x.fillRect(cx - h * 0.025, by - h * 0.6, h * 0.05, h * 0.6);
      for (let k = 0; k < 6; k++) {
        x.beginPath();
        x.ellipse(
          cx + (rnd(sd + k) - 0.5) * h * 0.62,
          by - h * (0.62 + rnd(sd + k + 7) * 0.3),
          h * 0.24,
          h * 0.13,
          0,
          0,
          7
        );
        x.fill();
      }
    };
    const trees = (n: number, f: (i: number) => number, h0: number, col: string, sd: number, clear: boolean) => {
      const F = S("forest"),
        J = S("jungle");
      if (F + J < 0.02) return;
      for (let i = 0; i < n; i++) {
        const cx = ((i + rnd(i + sd)) / n) * W;
        if (clear && Math.abs(cx - W * 0.66) < 46 * u) continue;
        const h = h0 * u * (0.6 + rnd(i + sd + 60) * 0.75);
        if (F > 0.02) pine(cx, f(cx) + 5 * u, h * F, col);
        if (J > 0.02) broad(cx, f(cx) + 6 * u, h * J * 1.05, col, i + sd);
      }
    };

    if (sea < 0.98) {
      x.globalAlpha = 1 - sea;
      trees(26, (i) => midY(i) - 4 * u, 46, tone(0.42), 1, false);
      shape(midY, tone(0.56));
      x.globalAlpha = 1;
    }
    if (sea > 0.02) {
      const y0 = hy + 4 * u;
      g = x.createLinearGradient(0, y0, 0, H * 0.8);
      const ice = S("ice");
      g.addColorStop(0, css(mix(hor, mid, 0.35 * (1 - ice)), sea));
      g.addColorStop(1, css(mix(mid, near, 0.75 - ice * 0.35), sea));
      x.fillStyle = g;
      x.fillRect(0, y0, W, H);
      for (let i = 0; i < 70; i++) {
        const p = Math.pow(rnd(i + 11), 1.7),
          y = y0 + p * H * 0.24,
          w = (12 + p * 90) * u,
          cx = rnd(i + 71) * W + Math.sin(T * 0.5 + i) * 7 * (1 - ice),
          a = sea * (0.1 + 0.3 * rnd(i + 31)) * (ice > 0.5 ? 0.6 : 0.6 + 0.4 * Math.sin(T * 1.2 + i * 2));
        x.strokeStyle = css(mix(hor, [255, 255, 255], 0.35), a);
        x.lineWidth = (0.6 + p) * u;
        x.beginPath();
        x.moveTo(cx - w / 2, y);
        if (ice > 0.5) {
          x.lineTo(cx + w * 0.1, y + 5 * p * u);
          x.lineTo(cx + w / 2, y - 3 * p * u);
        } else x.quadraticCurveTo(cx, y + 2 * u, cx + w / 2, y);
        x.stroke();
      }
      const gl = Math.max(S("sun"), S("volcano"));
      if (gl > 0.02)
        glow(
          W * (S("volcano") > 0.5 ? 0.36 : this.sun[0]),
          y0 + 26 * u,
          130 * u,
          S("volcano") > 0.5 ? [255, 122, 56] : [255, 232, 180],
          0.4 * gl
        );
    }
    if (S("river") > 0.02 && sea < 0.6) {
      const a = S("river"),
        yT = hy + 28 * u,
        yB = H * (F0 + 0.075),
        cx = (p: number) => W * (0.45 + 0.13 * Math.sin(p * 5.2 + 0.4));
      x.beginPath();
      for (let p = 0; p <= 1.001; p += 0.04) x.lineTo(cx(p) - (1.5 + p * p * 44) * u * a, yT + p * (yB - yT));
      for (let p = 1; p >= 0; p -= 0.04) x.lineTo(cx(p) + (1.5 + p * p * 44) * u * a, yT + p * (yB - yT));
      x.closePath();
      g = x.createLinearGradient(0, yT, 0, yB);
      g.addColorStop(0, css(hor, a));
      g.addColorStop(1, css(mid, a));
      x.fillStyle = g;
      x.fill();
      for (let i = 0; i < 18; i++) {
        const p = (rnd(i) + T * 0.03) % 1;
        x.strokeStyle = css([255, 255, 255], 0.3 * a * Math.sin(p * 3.14));
        x.lineWidth = 1;
        x.beginPath();
        const y = yT + p * (yB - yT),
          c = cx(p) + (rnd(i + 9) - 0.5) * 40 * p * u;
        x.moveTo(c - 8 * p * u, y);
        x.lineTo(c + 8 * p * u, y);
        x.stroke();
      }
    }

    if (dunes > 0.02)
      [
        [0.5, 0.33, 34, 0.34],
        [1.02, 0.3, 46, 0.46],
        [0.12, 0.37, 52, 0.6]
      ].forEach(([c, w, h, t], k) => {
        const cx = W * c,
          ww = W * (w + 0.22),
          by = hy + (34 + k * 26) * u,
          py = by - h * u;
        x.globalAlpha = dunes;
        x.fillStyle = tone(t + 0.1);
        x.beginPath();
        x.moveTo(cx - ww, by);
        x.quadraticCurveTo(cx - ww * 0.35, by - 4 * u, cx, py);
        x.quadraticCurveTo(cx + ww * 0.3, by - 8 * u, cx + ww, by);
        x.lineTo(cx + ww, H);
        x.lineTo(cx - ww, H);
        x.fill();
        x.fillStyle = tone(t - 0.16);
        x.beginPath();
        x.moveTo(cx, py);
        x.quadraticCurveTo(cx + ww * 0.3, by - 8 * u, cx + ww, by);
        x.lineTo(cx + ww * 0.25, by + 6 * u);
        x.quadraticCurveTo(cx + ww * 0.12, by - h * 0.3 * u, cx - ww * 0.06, by - h * 0.55 * u);
        x.quadraticCurveTo(cx - 6 * u, by - h * 0.85 * u, cx, py);
        x.fill();
        x.globalAlpha = 1;
      });
    // shelter
    const sx = W * 0.66,
      isl = Math.max(sea, 0),
      sy = midY(sx) * (1 - isl) + (hy + 46 * u) * isl + 5 * u,
      warm: Rgb = [255, 205, 128];
    const any = Math.max(S("cabin"), S("glass"), S("stilt"), S("hut"));
    if (any > 0.02) {
      if (isl > 0.3) {
        x.fillStyle = css(near, any * isl);
        x.beginPath();
        x.ellipse(sx, sy + 3 * u, 60 * u, 8 * u, 0, 0, 7);
        x.fill();
      }
      glow(sx, sy - 12 * u, 64 * u * air, warm, 0.5 * any);
      const dark = (a: number) => css(mix(near, [0, 0, 0], 0.15), a),
        win = (X: number, Y: number, w: number, h: number, a: number) => {
          x.fillStyle = css(warm, a);
          x.fillRect(sx + X * u, sy + Y * u, w * u, h * u);
        };
      const poly = (pts: number[][], a: number) => {
        x.fillStyle = dark(a);
        x.beginPath();
        pts.forEach(([px, py]) => x.lineTo(sx + px * u, sy + py * u));
        x.fill();
      };
      let a = S("cabin");
      if (a > 0.02) {
        poly(
          [
            [-20, 0],
            [-20, -17],
            [-25, -17],
            [0, -35],
            [25, -17],
            [20, -17],
            [20, 0]
          ],
          a
        );
        poly(
          [
            [9, -24],
            [9, -38],
            [14, -38],
            [14, -22]
          ],
          a
        );
        win(-11, -13, 8, 8, a);
        win(4, -13, 7, 13, a * 0.85);
      }
      a = S("glass");
      if (a > 0.02) {
        x.fillStyle = css(warm, 0.6 * a);
        x.beginPath();
        x.moveTo(sx - 26 * u, sy);
        x.lineTo(sx - 26 * u, sy - 15 * u);
        x.quadraticCurveTo(sx, sy - 48 * u, sx + 26 * u, sy - 15 * u);
        x.lineTo(sx + 26 * u, sy);
        x.fill();
        x.strokeStyle = dark(a);
        x.lineWidth = 1.3 * u;
        x.stroke();
        for (let k = -2; k <= 2; k++) {
          x.beginPath();
          x.moveTo(sx + k * 9 * u, sy);
          x.lineTo(sx + k * 8 * u, sy - (31 - k * k * 3) * u);
          x.stroke();
        }
        x.beginPath();
        x.moveTo(sx - 26 * u, sy - 15 * u);
        x.lineTo(sx + 26 * u, sy - 15 * u);
        x.stroke();
      }
      a = S("stilt");
      if (a > 0.02) {
        poly(
          [
            [-24, -10],
            [-24, -13],
            [-17, -13],
            [-17, -27],
            [-23, -27],
            [3, -37],
            [25, -27],
            [18, -27],
            [18, -13],
            [30, -13],
            [30, -10]
          ],
          a
        );
        [-20, -7, 7, 20].forEach((k) =>
          poly(
            [
              [k, -10],
              [k, 5],
              [k + 2, 5],
              [k + 2, -10]
            ],
            a
          )
        );
        win(-11, -24, 20, 9, a);
      }
      a = S("hut");
      if (a > 0.02) {
        poly(
          [
            [-27, -15],
            [0, -44],
            [27, -15]
          ],
          a
        );
        poly(
          [
            [-17, -15],
            [-15, 0],
            [15, 0],
            [17, -15]
          ],
          a
        );
        win(-5, -13, 10, 13, a);
        broad(sx - 40 * u, sy + 2 * u, 62 * u * a, dark(a), 5);
        broad(sx + 42 * u, sy + 2 * u, 74 * u * a, dark(a), 12);
      }
    }

    if (S("mist") > 0.02)
      bands(8, hy - 20 * u, H * (F0 + 0.045), mix(hor, [255, 255, 255], 0.2), 0.42 * S("mist"), 1.4);
    trees(11, frontY, 92, tone(0.84), 200, true);
    shape(frontY, tone(0.88));
    // The way here starts at the viewer's own feet.
    if (S("cave") < 0.5) {
      const side = (p: number, s: number) =>
        x.lineTo(
          W * (0.6 - 0.2 * p + 0.06 * Math.sin(p * 5.4)) + s * (1.5 + p * p * 46) * u,
          frontY(W * 0.6) + 2 * u + p * (H * (1 - F0) + 10 * u)
        );
      x.beginPath();
      for (let p = 0; p <= 1.001; p += 0.04) side(p, -1);
      for (let p = 1; p >= 0; p -= 0.04) side(p, 1);
      g = x.createLinearGradient(0, H * F0, 0, H);
      g.addColorStop(0, css(hor, 0.2 + 0.22 * S("path")));
      g.addColorStop(1, css(hor, 0.05 + 0.05 * S("path")));
      x.fillStyle = g;
      x.fill();
    }
    const gr = Math.max(S("meadow"), S("flowers") * 0.7);
    if (gr > 0.02)
      for (let i = 0; i < 130; i++) {
        const gx = rnd(i + 2) * W,
          by = frontY(gx) + 3,
          h = (9 + rnd(i + 40) * 24) * u * gr,
          sw = Math.sin(T * 1.1 + gx * 0.02) * 4 * u;
        x.strokeStyle = tone(0.8 + rnd(i) * 0.15);
        x.lineWidth = 1.2 * u;
        x.beginPath();
        x.moveTo(gx, by);
        x.quadraticCurveTo(gx, by - h * 0.6, gx + sw + (rnd(i + 5) - 0.5) * 9 * u, by - h);
        x.stroke();
      }
    if (S("flowers") > 0.02)
      for (let i = 0; i < 34; i++) {
        const gx = rnd(i + 300) * W,
          y = frontY(gx) - (4 + rnd(i + 9) * 18) * u + rnd(i + 77) * 26 * u;
        x.fillStyle = css(mix([250, 240, 220], [236, 168, 150], rnd(i + 3)), 0.85 * S("flowers"));
        x.beginPath();
        x.arc(gx, y, (1.2 + rnd(i) * 1.6) * u, 0, 7);
        x.fill();
      }

    // the traveller and lantern
    const fx = W * this.walk,
      fy = frontY(fx) + 2 * u,
      bob = Math.abs(this.walkTo - this.walk) > 0.004 && !this.still ? Math.sin(time * 9) * 0.8 * u : 0;
    glow(fx + 7 * u, fy - 9 * u, 30 * u * air, warm, 0.6);
    x.fillStyle = css(mix(near, [0, 0, 0], 0.45));
    x.beginPath();
    x.arc(fx, fy - 22 * u + bob, 2.9 * u, 0, 7);
    x.fill();
    x.beginPath();
    x.moveTo(fx - 2 * u, fy - 19.5 * u + bob);
    x.lineTo(fx + 2 * u, fy - 19.5 * u + bob);
    x.lineTo(fx + 4.6 * u, fy);
    x.lineTo(fx - 4.6 * u, fy);
    x.fill();
    x.fillStyle = css(warm);
    x.beginPath();
    x.arc(fx + 7 * u, fy - 9 * u + bob, 1.8 * u, 0, 7);
    x.fill();

    if (S("birds") > 0.02)
      for (let i = 0; i < 9; i++) {
        const bx = ((rnd(i + 6) * 0.35 + 0.3 + T * 0.008) % 1.1) * W,
          y = hy - H * (0.1 - rnd(i + 16) * 0.08),
          f = Math.sin(T * 5 + i * 2) * 2.4 * u,
          w = (4 + rnd(i) * 3) * u;
        x.strokeStyle = css(near, 0.75 * S("birds"));
        x.lineWidth = 1.2 * u;
        x.beginPath();
        x.moveTo(bx - w, y - f);
        x.quadraticCurveTo(bx - w * 0.3, y - 1.5 * u, bx, y);
        x.quadraticCurveTo(bx + w * 0.3, y - 1.5 * u, bx + w, y - f);
        x.stroke();
      }
    if (S("rain") > 0.02) {
      x.strokeStyle = css([215, 230, 232], 0.26 * S("rain"));
      x.lineWidth = 0.9;
      x.beginPath();
      for (let i = 0; i < 120; i++) {
        const y = ((rnd(i + 1) + T * (0.75 + rnd(i) * 0.4)) % 1) * H * 0.85,
          rx = rnd(i + 500) * W;
        x.moveTo(rx, y);
        x.lineTo(rx - 2, y + 15 * u);
      }
      x.stroke();
    }
    const drift = (n: number, col: Rgb, a: number, sx: number, sy: number, r: number) => {
      for (let i = 0; i < n; i++) {
        const px = (((rnd(i + 800) + T * sx * (0.5 + rnd(i))) % 1) + 1) % 1,
          py = (((rnd(i + 820) + T * sy * (0.5 + rnd(i + 2))) % 1) + 1) % 1;
        x.fillStyle = css(col, a * Math.sin(py * 3.14));
        x.beginPath();
        x.ellipse(px * W, py * H * 0.75, r * u * (1 + rnd(i)), r * 0.55 * u * (1 + rnd(i)), T + i, 0, 7);
        x.fill();
      }
    };
    if (S("wind") > 0.02) drift(20, hor, 0.75 * S("wind"), 0.07, 0.02, 1.7);
    if (S("snow") > 0.02) drift(60, [255, 255, 255], 0.85 * S("snow"), 0.01, 0.05, 1.1);
    if (S("embers") > 0.02)
      drift(34, S("cave") > 0.5 ? [140, 220, 235] : [255, 160, 90], 0.9 * S("embers"), 0.01, -0.03, 0.9);

    if (S("cave") > 0.02) {
      const a = S("cave"),
        dark = css(mix(near, [0, 0, 0], 0.3));
      x.fillStyle = dark;
      x.beginPath();
      x.moveTo(0, 0);
      for (let i = 0; i <= 22; i++) {
        const px = (i / 22) * W,
          e = Math.abs(px / W - 0.5) * 2;
        x.lineTo(px, a * H * (0.03 + 0.25 * e * e + (i % 2 ? 0.1 * rnd(i + 2) + 0.03 : 0)) - (1 - a) * 40);
      }
      x.lineTo(W, 0);
      x.fill();
      [0, 1].forEach((s) => {
        x.beginPath();
        x.moveTo(s * W, 0);
        for (let i = 0; i <= 12; i++) {
          const w = (0.05 + 0.1 * rnd(i + s * 30) + 0.1 * Math.abs(i / 12 - 0.5)) * W * a;
          x.lineTo(s ? W - w : w, (i / 12) * H * 0.75);
        }
        x.lineTo(s * W, H);
        x.fill();
      });
    }

    g = x.createLinearGradient(0, H * (F0 - 0.015), 0, H * (F0 + 0.185));
    g.addColorStop(0, css(near, 0));
    g.addColorStop(1, css(mix(near, [0, 0, 0], 0.2), 0.86));
    x.fillStyle = g;
    x.fillRect(0, H * (F0 - 0.015), W, H);
    this.close(x, W, H, T, u);
    // Shade the sky behind the words, so they stay readable in the brightest worlds. Where they reach lower
    // than usual the horizon and the sun are behind them, so the shade keeps its full strength all the way down.
    const shade = mix(top, [0, 0, 0], 0.5),
      end = this.shade + SHADE_FADE,
      deep = Math.min(1, (this.shade - SHADE) / 0.02);
    g = x.createLinearGradient(0, 0, 0, H * end);
    g.addColorStop(0, css(shade, 0.68));
    g.addColorStop(this.shade / end, css(shade, 0.62 + 0.06 * deep));
    g.addColorStop(1, css(shade, 0));
    x.fillStyle = g;
    x.fillRect(0, 0, W, H * end);
    const film = this.grain && x.createPattern(this.grain, "repeat");
    if (film) {
      x.fillStyle = film;
      x.fillRect(0, 0, W, H);
    }
  }
}
