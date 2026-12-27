import { describe, expect, it, vi } from "vitest";
import { Ambience } from "@/lib/ambience";
import { questions } from "@/data/quiz";
import { CALLS, LAYERS, soundsFor } from "@/lib/sounds";
import type { NatureWorldId } from "@/types/quiz";

const night = ["awakening-forest", "sound-birds", "crossroad-light", "shelter-cabin", "tired-stars"];
const own: [NatureWorldId, string][] = [
  ["mist-forest", "leaves"],
  ["morning-meadow", "bird"],
  ["clouded-sea", "waves"],
  ["mountain-wind", "howl"],
  ["rain-garden", "rain"],
  ["river-valley", "river"],
  ["desert-stars", "wind"],
  ["tropical-rainforest", "insects"],
  ["frozen-lake", "ice"],
  ["twilight-valley", "crickets"],
  ["volcanic-island", "rumble"],
  ["deep-cave", "drip"]
];

describe("the sound of each scene", () => {
  it("closes a half-built player and allows another attempt after a node fails", async () => {
    const close = vi.fn(async () => {});
    vi.stubGlobal("AudioContext", class { close = close; });
    vi.stubGlobal("DynamicsCompressorNode", class { constructor() { throw new Error("No audio node"); } });
    const player = new Ambience();
    try {
      expect(await player.start()).toBe(false);
      expect(close).toHaveBeenCalledTimes(1);
      player.stop();
      player.set(soundsFor(night));
      expect(await player.start()).toBe(false);
      expect(close).toHaveBeenCalledTimes(2);
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it.each(own)("%s is heard as %s", (world, sound) => {
    expect(soundsFor(night, world)[sound as "wind"]).toBeGreaterThan(0.3);
  });

  it("gives birds to the day and owls and crickets to the night", () => {
    const morning = soundsFor(night.slice(0, 2));
    const late = soundsFor(night);
    expect(morning.bird).toBeGreaterThan(0.5);
    expect(morning.owl + morning.crickets).toBe(0);
    expect(late.bird).toBe(0);
    expect(Math.min(late.owl, late.crickets)).toBeGreaterThan(0.5);
  });

  it("keeps living things out of the cave, the ice and the volcano", () => {
    for (const world of ["deep-cave", "frozen-lake", "volcanic-island"] as const) {
      const { bird, owl, crickets, insects } = soundsFor(night, world);
      expect(bird + owl + crickets + insects).toBe(0);
    }
  });

  it("stays within 0 to 1 for every answer in every world", () => {
    let paths: string[][] = [[]];
    for (const { choices } of questions) paths = paths.flatMap((path) => choices.map(({ id }) => [...path, id]));
    for (const world of [undefined, ...own.map(([name]) => name)])
      for (const path of paths) {
        const sounds = soundsFor(path, world);
        for (const name of [...LAYERS, ...CALLS]) {
          if (!(sounds[name] >= 0 && sounds[name] <= 1)) throw new Error(`${name} ${sounds[name]} ${world} ${path}`);
        }
      }
  });
});
