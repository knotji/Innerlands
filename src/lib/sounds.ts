import { featuresFor } from "@/lib/land";
import type { NatureWorldId } from "@/types/quiz";

/*
 * What can be heard in each scene, from the same features the landscape is painted with, so the ear and
 * the eye always agree. Only numbers here; the sounds themselves are made in ambience.ts.
 */
export const LAYERS = [
  "wind",
  "howl",
  "leaves",
  "grass",
  "waves",
  "river",
  "rain",
  "drops",
  "fire",
  "rumble",
  "cave",
  "crickets",
  "insects",
  "day",
  "night"
] as const;
/** Heard now and then instead of all the time. */
export const CALLS = ["bird", "owl", "drip", "ice"] as const;
export type Layer = (typeof LAYERS)[number];
export type Call = (typeof CALLS)[number];
export type Sounds = Record<Layer | Call, number>;

// How dark it is at each step of the walk, then under the sky the traveller asked for.
const WALK = [0.15, 0, 0, 0.3, 0.8];
const SKY: Record<string, number> = { "tired-sun": 0, "tired-mist": 0.55, "tired-rain": 0.55, "tired-stars": 1 };
const WORLD: Partial<Record<NatureWorldId, number>> = {
  "morning-meadow": 0,
  "desert-stars": 1,
  "twilight-valley": 0.85
};

export function nightFor(choiceIds: string[], world?: NatureWorldId): number {
  const sky = choiceIds.find((id) => id in SKY);
  return (world && WORLD[world]) ?? (sky ? SKY[sky] : WALK[Math.min(choiceIds.length, WALK.length - 1)]);
}

export function soundsFor(choiceIds: string[], world?: NatureWorldId): Sounds {
  const f = featuresFor(choiceIds, world);
  const on = (name: keyof typeof f) => f[name] ?? 0;
  const night = nightFor(choiceIds, world);
  const day = 1 - night;
  const open = 1 - on("cave");
  const trees = Math.max(on("forest"), on("jungle"), on("hut") * 0.6);
  const water = on("sea") * (1 - on("ice"));
  const wet = on("rain");
  // Nothing sings in a cave, on the ice or beside a volcano.
  const alive = open * (1 - on("ice")) * (1 - on("volcano"));

  const sounds: Sounds = {
    wind: open * (0.25 + 0.55 * Math.max(on("wind"), on("mountain") * 0.7, on("dunes"), on("snow") * 0.8)),
    howl: open * Math.max(on("wind") * 0.8, on("mountain") * 0.5, on("snow") * 0.6, on("dunes") * 0.35),
    leaves: open * trees * (0.45 + 0.35 * on("wind")),
    grass: open * Math.max(on("meadow"), on("flowers") * 0.5) * (0.45 + 0.35 * on("wind")),
    waves: water * (open ? 1 : 0.22) + (1 - on("sea")) * on("stilt") * 0.35,
    river: open * on("river") * 0.9,
    rain: wet > 0.5 ? wet : 0,
    drops: Math.max(wet > 0 && wet <= 0.5 ? 0.8 : 0, wet * on("glass") * 0.9, wet * trees * 0.5),
    fire: open * Math.max(on("volcano") * 0.8, on("cabin") * 0.4),
    rumble: on("volcano"),
    cave: on("cave"),
    crickets:
      alive * night * Math.max(on("meadow"), on("forest") * 0.8, 0.45) * (1 - wet * 0.75) * (1 - water * 0.6),
    insects: alive * on("jungle") * (0.45 + 0.35 * night),
    day: 0.3 + 0.7 * day,
    night,
    bird: alive * day * Math.max(on("birds"), trees * 0.4, 0.25) * (1 - wet * 0.4),
    owl: alive * (night > 0.5 ? night : 0) * trees * (1 - wet * 0.6),
    drip: on("cave"),
    ice: on("ice")
  };
  // "ความเงียบใต้ท้องฟ้ากว้าง": whoever asked for silence gets a quieter world, not an empty one.
  if (choiceIds.includes("sound-silence"))
    for (const name of [...LAYERS, ...CALLS]) if (name !== "day" && name !== "night") sounds[name] *= 0.6;
  return sounds;
}
