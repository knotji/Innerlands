import { loadImage } from "@napi-rs/canvas";
import { describe, expect, it } from "vitest";
import { worldOrder } from "@/data/quiz";
import { GET as linkImage } from "@/app/og/[id]/route";
import { GET as storyImage } from "@/app/result-image/[id]/route";

const call = (route: typeof storyImage, id: string) =>
  route(new Request(`http://localhost/x/${id}`), { params: Promise.resolve({ id }) });

// The old route answered 200 with an empty body for every world, so check the picture and not only the status.
describe("share images", () => {
  it.each(worldOrder)("draws %s", async (id) => {
    for (const [route, width, height] of [
      [storyImage, 1080, 1920],
      [linkImage, 1200, 630]
    ] as const) {
      const response = await call(route, id);
      const body = Buffer.from(await response.arrayBuffer());
      expect(response.status).toBe(200);
      expect(body.length).toBeGreaterThan(50_000);
      const image = await loadImage(body);
      expect([image.width, image.height]).toEqual([width, height]);
    }
  });

  it("draws the home preview and refuses unknown worlds", async () => {
    expect((await (await call(linkImage, "home")).arrayBuffer()).byteLength).toBeGreaterThan(50_000);
    expect((await call(storyImage, "nowhere")).status).toBe(404);
    expect((await call(linkImage, "toString")).status).toBe(404);
  });
});
