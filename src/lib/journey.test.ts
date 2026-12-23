import { describe, expect, it } from "vitest";
import { questions, results, worldOrder } from "@/data/quiz";
import { featuresFor } from "@/lib/land";
import { compareKeys, decodeAnswers, encodeAnswers, getNatureResult, rankWorlds } from "@/lib/personality";
import { answersFor } from "@/lib/share-image";
import { th, wrapThai } from "@/lib/thai";
import type { AnswerChoice, NatureWorldId } from "@/types/quiz";

const paths = questions.reduce<AnswerChoice[][]>(
  (all, question) => all.flatMap((path) => question.choices.map((choice) => [...path, choice])),
  [[]]
);

describe("finding a world", () => {
  it("never needs the order in the code to break a tie", () => {
    const key = (path: AnswerChoice[], world: NatureWorldId) => {
      const given = path.map((choice) => choice.weights[world] ?? 0);
      return [given.reduce((a, b) => a + b, 0), ...given.reverse()];
    };
    for (const path of paths) {
      const [first, second] = rankWorlds(path);
      expect(compareKeys(key(path, first), key(path, second)), encodeAnswers(path)).toBeGreaterThan(0);
    }
  });

  it("gives every world a fair share of the 1,024 paths", () => {
    const counts = Object.fromEntries(worldOrder.map((world) => [world, 0]));
    for (const path of paths) counts[getNatureResult(path).id]++;
    expect(paths).toHaveLength(1024);
    expect(Math.max(...Object.values(counts)) / Math.min(...Object.values(counts))).toBeLessThanOrEqual(2);
  });

  it("round-trips answers through a link and rejects anything else", () => {
    for (const path of paths) expect(decodeAnswers(encodeAnswers(path))).toEqual(path);
    for (const bad of [null, "", "4", "012301", "abc", "-1"]) expect(decodeAnswers(bad)).toBeNull();
  });

  it("ignores answers that belong to another world", () => {
    const path = paths[0];
    const world = getNatureResult(path).id;
    const other = worldOrder.find((id) => id !== world)!;
    expect(answersFor(world, encodeAnswers(path))).toHaveLength(5);
    expect(answersFor(other, encodeAnswers(path))).toBeNull();
    expect(answersFor(world, "00")).toBeNull();
  });
});

describe("the landscape", () => {
  it("changes with every answer and keeps the chosen shelter on arrival", () => {
    for (const question of questions) {
      for (const choice of question.choices)
        expect(Object.keys(featuresFor([choice.id])), choice.id).not.toHaveLength(0);
    }
    for (const path of paths) {
      const shelter = featuresFor([path[3].id]);
      expect(
        featuresFor(
          path.map((choice) => choice.id),
          getNatureResult(path).id
        )
      ).toMatchObject(shelter);
    }
  });
});

describe("Thai text", () => {
  it("never starts a line with a dangling mark, and loses nothing", () => {
    const texts = worldOrder.flatMap((id) => [results[id].quote, results[id].comfort, results[id].untold]);
    for (const text of texts) {
      for (const room of [10, 18, 30]) {
        const lines = wrapThai(text, (line) => line.length <= room);
        expect(lines.join("").replace(/[\s\u2060]/g, "")).toBe(text.replace(/\s/g, ""));
        for (const line of lines) expect(line, text).not.toMatch(/^[\u0e31\u0e33-\u0e3a\u0e45-\u0e4e]/);
      }
    }
    expect(th("ค่อย ๆ")).toBe("ค่อย\u00a0ๆ");
  });
});
