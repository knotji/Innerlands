import { createCanvas } from "@napi-rs/canvas";
import { describe, expect, it } from "vitest";
import { questions, worldOrder } from "@/data/quiz";
import { groundColourFor, Land, SHADE } from "@/lib/land";
import { getNatureResult } from "@/lib/personality";
import type { AnswerChoice, NatureWorldId } from "@/types/quiz";

const luminance = (r: number, g: number, b: number) => {
  const linear = (value: number) => ((value /= 255) <= 0.03928 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4);
  return 0.2126 * linear(r) + 0.7152 * linear(g) + 0.0722 * linear(b);
};
const INK = luminance(0xfb, 0xf7, 0xec);

type Screen = { width: number; height: number; from: number; to: number; shade: number; front: number };

/** Contrast between the words and the brightest single point of the picture behind them. */
function contrast({ width, height, from, to, shade, front }: Screen, ids: string[], world?: NatureWorldId) {
  const canvas = createCanvas(width, height);
  const context = canvas.getContext("2d");
  const land = new Land();
  land.still = true;
  land.frontTo = front;
  land.shadeTo = shade;
  land.set(ids, world);
  land.snap();
  land.draw(context as unknown as CanvasRenderingContext2D, width, height, 0);
  const { data } = context.getImageData(24, from, width - 48, to - from);
  let brightest = 0;
  for (let i = 0; i < data.length; i += 4) brightest = Math.max(brightest, luminance(data[i], data[i + 1], data[i + 2]));
  return (INK + 0.05) / (brightest + 0.05);
}

const paths = questions.reduce<AnswerChoice[][]>(
  (all, question) => all.flatMap((path) => question.choices.map((choice) => [...path, choice])),
  [[]]
);
const idsOf = (path: AnswerChoice[]) => path.map((choice) => choice.id);

// Measured in a browser: where the words start and end, and the shade and ground the page asks for there.
const SMALL = { width: 320, height: 568 };
const FIRST = { ...SMALL, from: 28, to: 251, shade: 0.455, front: 0.517 };
const FIRST_LYING_DOWN = { width: 568, height: 320, from: 28, to: 182, shade: 0.585, front: 0.521 };
const LONGEST_LINE = { ...SMALL, from: 96, to: 217, shade: 0.394, front: 0.76 };
const LONGEST_WORLD = { ...SMALL, from: 28, to: 218, shade: 0.396, front: 0.609 };

it("skips the zero-size frame on the way to the about page and paints again on return", () => {
  const context = createCanvas(32, 32).getContext("2d");
  const brush = context as unknown as CanvasRenderingContext2D;
  const land = new Land();
  for (const [width, height] of [[0, 0], [0, 32], [32, 0]]) land.draw(brush, width, height, 0);
  expect(context.getImageData(0, 0, 32, 32).data.some(Boolean)).toBe(false);
  land.draw(brush, 32, 32, 1);
  expect(context.getImageData(0, 0, 32, 32).data.some(Boolean)).toBe(true);
});

describe("the shade behind the words", () => {
  it("follows the words down on a short screen, so they stay readable over the horizon", () => {
    expect(contrast(FIRST, [])).toBeGreaterThan(4.5);
    expect(contrast(FIRST_LYING_DOWN, [])).toBeGreaterThan(4.5);
    // The same screens with the shade left where a tall phone has it.
    expect(contrast({ ...FIRST, shade: SHADE }, [])).toBeLessThan(4.5);
    expect(contrast({ ...FIRST_LYING_DOWN, shade: SHADE }, [])).toBeLessThan(4.5);
  });

  it("keeps a long line readable at every step of the walk", () => {
    for (const path of [paths[0], paths[341], paths[682], paths[1023]])
      for (let step = 1; step <= 5; step++)
        expect(contrast(LONGEST_LINE, idsOf(path.slice(0, step))), idsOf(path.slice(0, step)).join()).toBeGreaterThan(4.5);
  });

  it.each(worldOrder)("keeps the words readable in %s", (world) => {
    const path = paths.find((candidate) => getNatureResult(candidate).id === world)!;
    expect(contrast(LONGEST_WORLD, idsOf(path), world)).toBeGreaterThan(4.5);
  });
});

describe("the page below the picture", () => {
  it("continues in the colour of the ground, known before anything is drawn", () => {
    const colours = new Set(worldOrder.map((world) => groundColourFor(idsOf(paths.find((path) => getNatureResult(path).id === world)!), world)));
    for (const colour of colours) expect(colour).toMatch(/^rgba\(\d+,\d+,\d+,1\)$/);
    expect(colours.size).toBeGreaterThan(6);
    expect(groundColourFor([])).not.toBe(groundColourFor(idsOf(paths[0]), getNatureResult(paths[0]).id));
  });
});
