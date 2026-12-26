import { questions, results, worldOrder } from "@/data/quiz";
import type { AnswerChoice, NatureResult, NatureWorldId } from "@/types/quiz";

/**
 * The world with the most weight wins. On a tie the later answer decides, because the last question
 * asks what would comfort the traveller today; then the shelter, and so on back to the first.
 */
export function rankWorlds(choices: AnswerChoice[]): NatureWorldId[] {
  const key = (world: NatureWorldId) => {
    const given = choices.map((choice) => choice.weights[world] ?? 0);
    return [given.reduce((sum, value) => sum + value, 0), ...given.reverse()];
  };
  return [...worldOrder].sort((a, b) => compareKeys(key(b), key(a)));
}

export function compareKeys(a: number[], b: number[]): number {
  for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return a[i] - b[i];
  return 0;
}

export function getNatureResult(choices: AnswerChoice[]): NatureResult {
  return results[rankWorlds(choices)[0]];
}

/** Answers travel in links and storage as digits, for example "30103". Returns null for anything else. */
export function decodeAnswers(code: string | null | undefined): AnswerChoice[] | null {
  if (!code || !/^[0-3]{1,5}$/.test(code)) return null;
  return [...code].map((digit, index) => questions[index].choices[Number(digit)]);
}

export function encodeAnswers(choices: AnswerChoice[]): string {
  return choices.map((choice, index) => questions[index].choices.indexOf(choice)).join("");
}

export const isWorld = (id: string): id is NatureWorldId => Object.prototype.hasOwnProperty.call(results, id);

/** The answers behind a world, or null when the code is missing or belongs to another world. */
export function answersFor(world: NatureWorldId, code: string | null | undefined): string[] | null {
  const answers = decodeAnswers(code);
  if (answers?.length !== 5 || getNatureResult(answers).id !== world) return null;
  return answers.map((answer) => answer.id);
}

/** Shared by the result page and the offline walk. A broken code still opens the world named by the link. */
export function sharedWorld(id: string, a?: string | string[]) {
  if (!isWorld(id)) return null;
  return { result: results[id], code: typeof a === "string" && answersFor(id, a) ? a : null };
}
