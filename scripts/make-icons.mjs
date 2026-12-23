// Draws every app icon from assets/icon.svg. Run `npm run icons` after changing it.
import { readFile, writeFile } from "node:fs/promises";
import { createCanvas, loadImage } from "@napi-rs/canvas";

const picture = await loadImage(await readFile("assets/icon.svg"));

// Phones cut their own shape out of the full-bleed files. The rounded ones are shown as they are.
for (const [file, size, rounded] of [
  ["public/icons/icon-192.png", 192, true],
  ["public/icons/icon-512.png", 512, true],
  ["public/icons/maskable-192.png", 192, false],
  ["public/icons/maskable-512.png", 512, false],
  ["src/app/icon.png", 96, true],
  ["src/app/apple-icon.png", 180, false]
]) {
  picture.width = picture.height = size;
  const canvas = createCanvas(size, size);
  const context = canvas.getContext("2d");
  if (rounded) {
    context.roundRect(0, 0, size, size, size * 0.225);
    context.clip();
  }
  context.drawImage(picture, 0, 0, size, size);
  await writeFile(file, canvas.toBuffer("image/png"));
}
