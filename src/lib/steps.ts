import { decodeAnswers, sharedWorld } from "@/lib/personality";

export type Phase = "intro" | "ask" | "reply" | "arrive" | "result" | "rest";

/**
 * `at` counts steps inside the site. `mine` is unknown on a fresh bookmark until we check the saved walk.
 * `rest` and `sheet` are the two screens that share an address.
 */
export type Place = { at: number; mine?: boolean; rest?: boolean; sheet?: boolean };

export const placeFrom = (state: unknown): Place => {
  const { at, mine, rest, sheet } = (state ?? {}) as Partial<Place>;
  return { at: typeof at === "number" ? at : 0, mine: typeof mine === "boolean" ? mine : undefined, rest: rest === true, sheet: sheet === true };
};

export const phaseFor = (code: string | null, resting = false): Phase =>
  code === null ? "intro" : code.length !== 5 ? "ask" : resting ? "rest" : "result";

/** A service worker redirect carries the world even when its answers are missing or damaged. */
export const offlineWorldIn = (search: string) => {
  const query = new URLSearchParams(search);
  const id = query.get("world");
  if (!id || query.get("from") !== "friend") return null;
  const codes = query.getAll("a");
  return sharedWorld(id, codes.length === 1 ? codes[0] : undefined);
};

export const codeIn = (search: string) => {
  const query = new URLSearchParams(search);
  const codes = query.getAll("a");
  if (codes.length !== 1) return null;
  const code = codes[0];
  if (query.get("from") === "friend") {
    if (query.has("world")) return offlineWorldIn(search)?.code ?? null;
    // Older workers sent only the answers. Never resume a partial walk from a friend's link.
    if (code.length !== 5) return null;
  }
  return code === "" || decodeAnswers(code) ? code : null;
};

export const addressFor = (code: string | null) => (code === null ? "/" : `/?a=${code}`);

/** The service worker adds from=friend when it rebuilds someone else's world from its link. */
export const fromFriend = (search: string) => new URLSearchParams(search).get("from") === "friend";

/** A finished world that came in a link: it is shown as a visit, and never kept as the visitor's own. */
export const isVisit = (search: string, place: Place, saved: string | null) => {
  if (offlineWorldIn(search)) return true;
  const code = codeIn(search);
  if (code?.length !== 5) return false;
  return fromFriend(search) || !(place.mine ?? (code === saved));
};

/** How long a line stays before the walk moves on: the old pace for a short one, longer for a long one. */
export const lingerFor = (text: string) => Math.max(2700, 1100 + 80 * text.replace(/\s/g, "").length);
