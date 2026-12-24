// Draws every app icon from assets/icon.svg. Run `npm run icons` after changing it.
import { readFile, writeFile } from "node:fs/promises";
import { createCanvas, loadImage } from "@napi-rs/canvas";

const svg = await readFile("assets/icon.svg", "utf8");
const picture = await loadImage(Buffer.from(svg));
// Android may cut a circle out of the middle 80%, so the art is smaller in those files.
const inCircle = await loadImage(Buffer.from(svg.replace('id="art"', 'id="art" transform="translate(256 256) scale(.88) translate(-256 -256)"')));

// Phones cut their own shape out of the full-bleed files. The rounded ones are shown as they are.
for (const [file, size, rounded] of [
  ["public/icons/icon-192.png", 192, true],
  ["public/icons/icon-512.png", 512, true],
  ["public/icons/maskable-192.png", 192, false],
  ["public/icons/maskable-512.png", 512, false],
  ["src/app/icon.png", 96, true],
  ["src/app/apple-icon.png", 180, false]
]) {
  const art = file.includes("maskable") ? inCircle : picture;
  art.width = art.height = size;
  const canvas = createCanvas(size, size);
  const context = canvas.getContext("2d");
  if (rounded) {
    context.roundRect(0, 0, size, size, size * 0.225);
    context.clip();
  }
  context.drawImage(art, 0, 0, size, size);
  await writeFile(file, canvas.toBuffer("image/png"));
}
