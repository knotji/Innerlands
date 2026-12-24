import { decodeAnswers } from "@/lib/personality";

export type Phase = "intro" | "ask" | "reply" | "arrive" | "result" | "rest";

/**
 * What each history entry remembers. `at` counts the steps taken inside the site, `mine` marks a step the
 * visitor took here (not a link they opened), `rest` and `sheet` are the two screens that share an address.
 */
export type Place = { at: number; mine?: boolean; rest?: boolean; sheet?: boolean };

export const placeFrom = (state: unknown): Place => {
  const { at, mine, rest, sheet } = (state ?? {}) as Partial<Place>;
  return { at: typeof at === "number" ? at : 0, mine: mine === true, rest: rest === true, sheet: sheet === true };
};

export const phaseFor = (code: string | null, resting = false): Phase =>
  code === null ? "intro" : code.length !== 5 ? "ask" : resting ? "rest" : "result";

export const codeIn = (search: string) => {
  const code = new URLSearchParams(search).get("a");
  return code === "" || decodeAnswers(code) ? code : null;
};

export const addressFor = (code: string | null) => (code === null ? "/" : `/?a=${code}`);

/** The service worker adds from=friend when it rebuilds someone else's world from its link. */
export const fromFriend = (search: string) => new URLSearchParams(search).get("from") === "friend";

/** A finished world that came in a link: it is shown as a visit, and never kept as the visitor's own. */
export const isVisit = (search: string, place: Place, saved: string | null) => {
  const code = codeIn(search);
  if (code?.length !== 5) return false;
  return fromFriend(search) || !(place.mine || code === saved);
};

/** How long a line stays before the walk moves on: the old pace for a short one, longer for a long one. */
export const lingerFor = (text: string) => Math.max(2700, 1100 + 80 * text.replace(/\s/g, "").length);
