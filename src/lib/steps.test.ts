import { describe, expect, it } from "vitest";
import { addressFor, codeIn, fromFriend, isVisit, lingerFor, phaseFor, placeFrom } from "@/lib/steps";
import { arrivalLine, questions } from "@/data/quiz";

describe("reading the address", () => {
  it("takes only answers the walk could have given", () => {
    expect(codeIn("")).toBeNull();
    expect(codeIn("?a=")).toBe("");
    expect(codeIn("?a=301")).toBe("301");
    expect(codeIn("?a=30103&from=friend")).toBe("30103");
    expect(codeIn("?a=301&from=friend")).toBeNull();
    expect(codeIn("?a=30103&a=03030&from=friend")).toBeNull();
    for (const bad of ["?a=4", "?a=301031", "?a=abc", "?a=-1", "?a=30103%0A", "?b=30103", "?a=3 0"])
      expect(codeIn(bad), bad).toBeNull();
  });

  it.each(["?a=30103&a=00000", "?a=30103&a=30103", "?a=&a=1", "?a=301&a=", "?a=30103&%61=2"])(
    "never chooses the first of multiple answer codes on the home page: %s",
    (search) => {
      expect(codeIn(search)).toBeNull();
      expect(isVisit(search, placeFrom(null), "30103")).toBe(false);
    }
  );

  it("opens the step the answers stand for", () => {
    expect(phaseFor(null)).toBe("intro");
    expect(phaseFor("")).toBe("ask");
    expect(phaseFor("3010")).toBe("ask");
    expect(phaseFor("30103")).toBe("result");
    expect(phaseFor("30103", true)).toBe("rest");
    // Resting only exists in a finished world.
    expect(phaseFor("301", true)).toBe("ask");
    expect(phaseFor(null, true)).toBe("intro");
  });

  it("writes an address that reads back the same", () => {
    expect(addressFor(null)).toBe("/");
    for (const code of ["", "3", "30103"]) expect(codeIn(addressFor(code).slice(1))).toBe(code);
  });

  it("reads its own notes from the history and ignores anything else", () => {
    expect(placeFrom(null)).toEqual({ at: 0, mine: undefined, rest: false, sheet: false });
    expect(placeFrom({ __NA: true, at: "2", mine: 1, rest: "yes" })).toEqual({ at: 0, mine: undefined, rest: false, sheet: false });
    expect(placeFrom({ __NA: true, at: 3, mine: true, sheet: true })).toEqual({ at: 3, mine: true, rest: false, sheet: true });
  });
});

describe("a world from a link", () => {
  const own = placeFrom({ at: 5, mine: true });
  const cold = placeFrom(null);

  it("is a visit when the visitor did not walk there", () => {
    expect(fromFriend("?a=30103&from=friend")).toBe(true);
    expect(fromFriend("?a=30103")).toBe(false);
    // Rebuilt offline from a friend's link.
    expect(isVisit("?a=30103&from=friend", cold, null)).toBe(true);
    expect(isVisit("?a=30103&from=friend", cold, "30103")).toBe(true);
    // An address copied from someone's address bar.
    expect(isVisit("?a=30103", cold, null)).toBe(true);
    expect(isVisit("?a=30103", cold, "00000")).toBe(true);
  });

  it("is the visitor's own after walking, on refresh, and when it is the one they kept", () => {
    expect(isVisit("?a=30103", own, null)).toBe(false);
    expect(isVisit("?a=30103", own, "00000")).toBe(false);
    expect(isVisit("?a=30103", cold, "30103")).toBe(false);
  });

  it("never applies to the walk itself", () => {
    for (const search of ["", "?a=", "?a=301", "?a=301&from=friend", "?a=junk&from=friend"])
      expect(isVisit(search, cold, null), search).toBe(false);
  });

  it("keeps a bookmark's original role when another tab changes the saved walk", () => {
    expect(isVisit("?a=30103", placeFrom({ mine: false }), "30103")).toBe(true);
    expect(isVisit("?a=30103", placeFrom({ mine: true }), "00000")).toBe(false);
    expect(isVisit("?a=30103&from=friend", placeFrom({ mine: true }), "30103")).toBe(true);
  });
});

describe("how long a line stays", () => {
  it("keeps the old pace for the shortest line and gives long ones more time", () => {
    const replies = questions.flatMap((question) => question.choices.map((choice) => choice.reply));
    const times = [...replies, arrivalLine].map(lingerFor);
    expect(Math.min(...times)).toBe(2700);
    expect(Math.max(...times)).toBeGreaterThan(4000);
    expect(Math.max(...times)).toBeLessThan(7000);
    expect(lingerFor("ก".repeat(40))).toBeGreaterThan(lingerFor("ก".repeat(30)));
  });
});
