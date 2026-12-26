import { loadImage } from "@napi-rs/canvas";
import { describe, expect, it } from "vitest";
import { questions, worldOrder } from "@/data/quiz";
import { GET as linkImage } from "@/app/og/[id]/route";
import { GET as storyImage } from "@/app/result-image/[id]/route";
import ResultPage, { generateMetadata } from "@/app/result/[id]/page";
import { encodeAnswers, getNatureResult } from "@/lib/personality";
import { pictures, renders } from "@/lib/share-image";
import type { AnswerChoice, NatureWorldId } from "@/types/quiz";

let callers = 0;
/** Each caller is a new address, unless the test is about one address. */
const call = (route: typeof storyImage, id: string, query = "", headers: HeadersInit = { "x-real-ip": `10.0.0.${callers++}` }) =>
  route(new Request(`http://localhost/x/${id}${query}`, { headers }), { params: Promise.resolve({ id }) });
const bytes = async (response: Response) => Buffer.from(await response.arrayBuffer());

const paths = questions.reduce<AnswerChoice[][]>(
  (all, question) => all.flatMap((path) => question.choices.map((choice) => [...path, choice])),
  [[]]
);
const codesFor = (world: NatureWorldId) => paths.filter((path) => getNatureResult(path).id === world).map(encodeAnswers);
const HOSTILE = ["4", "0", "0000", "000000", "00000 ", "abcde", "-1", "0x000", "00000&x=1", "../../etc", "%00", "๐๐๐๐๐", "9".repeat(5000)];

// The old route answered 200 with an empty body for every world, so check the picture and not only the status.
describe("share images", () => {
  it.each(worldOrder)("draws %s", async (id) => {
    for (const [route, width, height] of [
      [storyImage, 1080, 1920],
      [linkImage, 1200, 630]
    ] as const) {
      const response = await call(route, id);
      const body = await bytes(response);
      expect(response.status).toBe(200);
      expect(response.headers.get("cache-control")).toBe("public, max-age=86400");
      expect(body.length).toBeGreaterThan(50_000);
      const image = await loadImage(body);
      expect([image.width, image.height]).toEqual([width, height]);
    }
  });

  it("draws the home preview and refuses unknown worlds", async () => {
    expect((await bytes(await call(linkImage, "home"))).length).toBeGreaterThan(50_000);
    expect((await call(storyImage, "nowhere")).status).toBe(404);
    expect((await call(storyImage, "home")).status).toBe(404);
    expect((await call(linkImage, "toString")).status).toBe(404);
  });

  it("draws a world from its own answers once, and serves it from memory after that", async () => {
    const world = worldOrder[0];
    const [code] = codesFor(world);
    const plain = await bytes(await call(storyImage, world));
    const before = pictures.size;
    const first = await bytes(await call(storyImage, world, `?a=${code}`));
    expect(pictures.size).toBe(before + 1);
    expect(first.equals(plain)).toBe(false);
    const again = await bytes(await call(storyImage, world, `?a=${code}`));
    expect(again.equals(first)).toBe(true);
    expect(pictures.size).toBe(before + 1);
  });

  it("discards repeated answer parameters in both picture formats just like the result page", async () => {
    for (const route of [storyImage, linkImage]) {
      const plain = await bytes(await call(route, "mist-forest"));
      const own = await bytes(await call(route, "mist-forest", "?a=00000&v=3"));
      expect(own.equals(plain)).toBe(false);
      for (const query of ["?a=00000&a=30103", "?a=00000&a=00000", "?a=&a=00000"]) {
        expect((await bytes(await call(route, "mist-forest", query))).equals(plain), query).toBe(true);
      }
    }
  });

  it("answers made-up and borrowed answers with the plain picture, without drawing anything new", async () => {
    const world = worldOrder[0];
    const other = worldOrder[1];
    const one = { "x-real-ip": "203.0.113.9" };
    for (const route of [storyImage, linkImage]) {
      const plain = await bytes(await call(route, world));
      const before = pictures.size;
      // Far more than one address may draw: every one of these must come from memory.
      for (const junk of [...HOSTILE, codesFor(other)[0], ...Array.from({ length: 40 }, (_, i) => `junk${i}`)]) {
        const response = await call(route, world, `?a=${encodeURIComponent(junk)}`, one);
        expect(response.status, junk.slice(0, 20)).toBe(200);
        expect((await bytes(response)).equals(plain), junk.slice(0, 20)).toBe(true);
      }
      expect(pictures.size).toBe(before);
    }
    const home = await bytes(await call(linkImage, "home"));
    expect((await bytes(await call(linkImage, "home", "?a=00000", one))).equals(home)).toBe(true);
  });

  it("makes an address wait once it has asked for too many new pictures", async () => {
    const world = worldOrder[2];
    const [known, fresh] = codesFor(world);
    await call(linkImage, world, `?a=${known}`);
    // The proxy's own header wins; without it, the entry the nearest proxy added.
    const busy = { "x-real-ip": "198.51.100.7", "x-forwarded-for": "1.2.3.4" };
    const sameBusy = { "x-forwarded-for": "9.9.9.9, 198.51.100.7" };
    while (!renders.wait("198.51.100.7"));
    for (const headers of [busy, sameBusy]) {
      const refused = await call(linkImage, world, `?a=${fresh}`, headers);
      expect(refused.status).toBe(429);
      expect(Number(refused.headers.get("retry-after"))).toBeGreaterThan(0);
      expect(Number(refused.headers.get("retry-after"))).toBeLessThanOrEqual(600);
      expect(refused.headers.get("cache-control")).toBe("no-store");
    }
    // Pictures already drawn still reach them, and other addresses are not held up.
    expect((await call(linkImage, world, `?a=${known}`, busy)).status).toBe(200);
    expect((await call(linkImage, world, `?a=${fresh}`, { "x-forwarded-for": "198.51.100.7, 9.9.9.9" })).status).toBe(200);
  });
});

describe("the page behind a shared link", () => {
  const world = worldOrder[0];
  const [code] = codesFor(world);
  const open = async (id: string, a?: string | string[]) =>
    (await ResultPage({ params: Promise.resolve({ id }), searchParams: Promise.resolve({ a }) })).props.shared;

  it("keeps the answers only when they lead to this world", async () => {
    expect(await open(world, code)).toMatchObject({ result: { id: world }, code });
    expect((await open(world)).code).toBeNull();
    for (const bad of [codesFor(worldOrder[1])[0], code.slice(0, 4), [code, code], ...HOSTILE])
      expect((await open(world, bad)).code, String(bad).slice(0, 20)).toBeNull();
  });

  it("asks for the link picture with the same answers, and has no page for unknown worlds", async () => {
    const preview = async (a?: string) =>
      (await generateMetadata({ params: Promise.resolve({ id: world }), searchParams: Promise.resolve({ a }) })).openGraph;
    expect(await preview(code)).toMatchObject({ images: [{ url: `/og/${world}?a=${code}` }] });
    expect(await preview("junk")).toMatchObject({ images: [{ url: `/og/${world}` }] });
    await expect(open("nowhere", code)).rejects.toThrow();
    await expect(open("__proto__")).rejects.toThrow();
  });
});
