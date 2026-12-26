import { readFileSync } from "node:fs";
import { afterEach, describe, expect, it, vi } from "vitest";
import { codeIn, isVisit, offlineWorldIn, placeFrom } from "@/lib/steps";

// The worker is a plain script, so it runs here as the browser runs it, with the browser's parts played by stand-ins.
const source = readFileSync("public/sw.js", "utf8");
const ORIGIN = "https://innerlands.test";

type Net = (request: { url: string }) => Promise<Response>;

function worker(net: Net, saved: Record<string, string> = { "/": "<html>saved</html>" }) {
  const listeners: Record<string, (event: unknown) => void> = {};
  const scope = {
    addEventListener: (name: string, listener: (event: unknown) => void) => (listeners[name] = listener),
    caches: {
      match: async (key: string) => (key in saved ? new Response(saved[key]) : undefined),
      open: async () => ({ match: async () => undefined, put: async () => {}, keys: async () => [], delete: async () => {} }),
      keys: async () => []
    },
    fetch: net,
    location: new URL(`${ORIGIN}/sw.js`),
    // A worker resolves a redirect against its own address; Node needs it spelled out.
    Response: class extends Response {
      static redirect(to: string | URL, status?: number) {
        return Response.redirect(new URL(to, ORIGIN), status);
      }
    },
    clients: { claim: async () => {} },
    skipWaiting: async () => {}
  };
  new Function(...Object.keys(scope), source)(...Object.values(scope));

  /** Sends one request through the worker. Resolves to undefined when the worker leaves it to the browser. */
  return (path: string, mode = "navigate", method = "GET") => {
    let answer: Promise<Response> | undefined;
    const url = path.startsWith("http") ? path : ORIGIN + path;
    listeners.fetch({
      request: { url, mode, method },
      respondWith: (response: Promise<Response>) => (answer = response),
      waitUntil: (work: Promise<unknown>) => void work.catch(() => {})
    });
    return answer;
  };
}

const offline: Net = () => Promise.reject(new TypeError("offline"));
const never: Net = () => new Promise(() => {});
const serves =
  (body: string, status = 200): Net =>
  async () =>
    new Response(body, { status });

afterEach(() => vi.useRealTimers());

describe("the offline worker", () => {
  describe.each(["offline", "slow"])("result links when %s", (network) => {
    it.each([
      ["mountain-wind", "?a=30103", "30103"],
      ["mist-forest", "?a=00000", "00000"],
      ["mist-forest", "?a=30103", null],
      ["mist-forest", "?a=30", null],
      ["mist-forest", "?a=00000&a=00000", null],
      ["mist-forest", "?a=00000%26world%3Dx%23&from=me&b=2", null],
      ["mist-forest", "", null]
    ] as const)("opens %s%s as a visit, discarding only invalid answers", async (id, query, expected) => {
      vi.useFakeTimers();
      const pending = worker(network === "slow" ? never : offline)(`/result/${id}${query}`)!;
      if (network === "slow") {
        await vi.advanceTimersByTimeAsync(3999);
        await expect(Promise.race([pending, "waiting"])).resolves.toBe("waiting");
        await vi.advanceTimersByTimeAsync(1);
      }
      const response = await pending;
      const to = new URL(response.headers.get("location")!);
      expect(response.status).toBe(302);
      expect(to.pathname).toBe("/");
      expect(to.searchParams.get("from")).toBe("friend");
      expect(to.searchParams.get("b")).toBeNull();
      expect(offlineWorldIn(to.search)).toMatchObject({ result: { id }, code: expected });
      expect(codeIn(to.search)).toBe(expected);
      expect(isVisit(to.search, placeFrom({ mine: true }), "00000")).toBe(true);
    });
  });

  it("never treats an unknown world as a walk even when its answers look valid", async () => {
    const to = new URL((await worker(offline)("/result/__proto__?a=30103"))!.headers.get("location")!);
    expect(offlineWorldIn(to.search)).toBeNull();
    expect(codeIn(to.search)).toBeNull();
  });

  it("serves the saved page for the walk itself, with or without answers", async () => {
    for (const path of ["/", "/?a=301"]) expect(await (await worker(offline)(path))!.text()).toBe("<html>saved</html>");
    expect(await (await worker(serves("oops", 503))("/"))!.text()).toBe("<html>saved</html>");
  });

  it("prefers the network when it answers", async () => {
    expect(await (await worker(serves("<html>fresh</html>"))("/result/mist-forest?a=30103"))!.text()).toBe("<html>fresh</html>");
    expect((await worker(serves("gone", 404))("/result/nowhere"))!.status).toBe(404);
  });

  it("has nothing to give before the page was ever saved", async () => {
    expect((await worker(offline, {})("/result/mist-forest?a=30103"))!.type).toBe("error");
  });

  it("leaves the health check, other sites and anything that is not a read alone", () => {
    const ask = worker(serves("ok"));
    expect(ask("/api/health")).toBeUndefined();
    expect(ask("/api/health", "cors")).toBeUndefined();
    expect(ask("/", "navigate", "POST")).toBeUndefined();
    expect(ask("https://elsewhere.test/")).toBeUndefined();
    expect(ask("/result-image/mist-forest?a=30103", "cors")).toBeUndefined();
    expect(ask("/og/home", "no-cors")).toBeUndefined();
  });

  it("serves built files from its copy first", async () => {
    const ask = worker(serves("from network"), { "/": "x", "/_next/static/a.js": "from copy" });
    expect(await (await ask("/_next/static/a.js", "no-cors"))!.text()).toBe("from copy");
    expect(await (await ask("/_next/static/b.js", "no-cors"))!.text()).toBe("from network");
  });
});
