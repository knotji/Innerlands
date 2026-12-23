import { loadImage } from "@napi-rs/canvas";
import { expect, it } from "vitest";
import manifest from "@/app/manifest";

// Browsers quietly refuse to install when a listed picture is missing or not the size it claims.
it("lists only pictures that exist at the size it claims", async () => {
  const { icons = [], screenshots = [] } = manifest();
  expect(icons.map((icon) => icon.purpose)).toEqual(["any", "any", "maskable", "maskable"]);
  for (const { src, sizes } of [...icons, ...screenshots]) {
    const image = await loadImage(`public${src}`);
    expect(`${image.width}x${image.height}`, src).toBe(sizes);
  }
});
