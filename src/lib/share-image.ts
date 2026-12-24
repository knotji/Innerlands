import path from "node:path";
import { createCanvas, GlobalFonts, type Canvas } from "@napi-rs/canvas";
import { results } from "@/data/quiz";
import { Land, paintGrain } from "@/lib/land";
import { Limiter, Recent } from "@/lib/limits";
import { decodeAnswers, getNatureResult } from "@/lib/personality";
import { drawQr } from "@/lib/qr";
import { siteDescription, siteName, siteUrl } from "@/lib/site";
import { wrapThai } from "@/lib/thai";
import type { NatureWorldId } from "@/types/quiz";

const FAMILY = '"Trirong Thai", "Trirong Latin"';
const INK = "#fbf7ec";
let grain: Canvas | null = null;

function prepare() {
  if (grain) return grain;
  const files = path.join(process.cwd(), "node_modules/@fontsource/trirong/files");
  for (const weight of [400, 500]) {
    for (const [subset, family] of [
      ["thai", "Trirong Thai"],
      ["latin", "Trirong Latin"]
    ]) {
      const file = path.join(files, `trirong-${subset}-${weight}-normal.woff2`);
      if (!GlobalFonts.registerFromPath(file, family)) throw new Error(`Font not loaded: ${file}`);
    }
  }
  const tile = createCanvas(160, 160);
  const context = tile.getContext("2d");
  const pixels = context.createImageData(160, 160);
  paintGrain(pixels.data);
  context.putImageData(pixels, 0, 0);
  grain = tile;
  return tile;
}

/** The answers behind a world, or null when the code is missing or belongs to another world. */
export function answersFor(world: NatureWorldId, code: string | null | undefined): string[] | null {
  const answers = decodeAnswers(code);
  if (answers?.length !== 5 || getNatureResult(answers).id !== world) return null;
  return answers.map((answer) => answer.id);
}

type Shape = "story" | "link";

/** Renders the picture people save (story, 1080x1920) or see in a link preview (link, 1200x630). */
export function renderShareImage(world: NatureWorldId | null, shape: Shape, code?: string | null): Buffer {
  const [width, height, scale] = shape === "story" ? [1080, 1920, 1080 / 375] : [1200, 630, 1.6];
  const canvas = createCanvas(width, height);
  const context = canvas.getContext("2d");
  const land = new Land();
  land.grain = prepare() as unknown as CanvasImageSource;
  land.still = true;
  land.frontTo = shape === "story" ? 0.69 : 0.8;
  if (world) land.set(answersFor(world, code) ?? ["shelter-cabin"], world);
  else land.set(["awakening-forest", "crossroad-light", "shelter-cabin", "tired-stars"]);
  land.snap();
  context.scale(scale, scale);
  const W = width / scale;
  const H = height / scale;
  land.draw(context as unknown as CanvasRenderingContext2D, W, H, 0);

  context.fillStyle = INK;
  context.textBaseline = "alphabetic";
  const left = shape === "story" ? 28 : 40;
  const write = (text: string, y: number, size: number, weight: number, leading: number, room: number) => {
    context.font = `${weight} ${size}px ${FAMILY}`;
    for (const line of wrapThai(text, (candidate) => context.measureText(candidate).width <= room)) {
      context.fillText(line, left, y);
      y += size * leading;
    }
    return y;
  };

  const result = world && results[world];
  if (shape === "link") {
    const next = write(result ? result.worldName : siteName, 66, result ? 38 : 50, 400, 1.4, W - left * 2);
    write(result ? result.quote : siteDescription, next - 8, 19, 400, 1.65, W * 0.72);
    return canvas.toBuffer("image/jpeg", 90);
  }
  const name = result ? result.worldName : siteName;
  context.font = `400 37px ${FAMILY}`;
  const nameSize = Math.min(37, Math.floor((37 * (W - left * 2)) / context.measureText(name).width));
  const next = write(name, 84, nameSize, 400, 1.4, W - left * 2);
  write(result ? result.quote : siteDescription, next - 8, 17.5, 400, 1.75, W - left * 2);
  // The way back is a code to scan, since nobody can tap an address inside a picture. It leads to this world's own page.
  // 273 px gives squares of 7 px with a clear edge of three: read from this picture on another phone, even shown a quarter of its size.
  const QR = 273;
  const foot = H - 50;
  const qrTop = Math.round(foot * scale) + 8 - QR;
  if (result) {
    // The comforting words stay on the dark ground, in the room left of the code, and end above the site's name.
    const room = W - left * 2 - QR / scale - 12;
    context.font = `400 16.5px ${FAMILY}`;
    const lines = wrapThai(result.comfort, (candidate) => context.measureText(candidate).width <= room).length;
    write(result.comfort, Math.min(H * 0.795, foot - 26 - (lines - 1) * 16.5 * 1.75), 16.5, 400, 1.75, room);
  }
  context.globalAlpha = 0.8;
  write(`${siteName}  ${new URL(siteUrl).host}`, foot, 12.5, 400, 1, W - left * 2);
  context.globalAlpha = 1;
  // Drawn in real pixels: a square that lands between two pixels is what makes a phone camera give up.
  context.setTransform(1, 0, 0, 1, 0, 0);
  drawQr(context, result ? `${siteUrl}/result/${result.id}` : siteUrl, width - Math.round(left * scale) - QR, qrTop, QR, "#15211f", "#fbf7ec");
  return canvas.toBuffer("image/jpeg", 90);
}

/** Every picture drawn lately. One is about 320 KB, so 200 of them stay under 70 MB. */
export const pictures = new Recent<Buffer>(200);
/** Drawing takes a third of a second of the only processor, so one address may ask for 30 new ones in ten minutes. */
export const renders = new Limiter(30, 10 * 60_000);

// The host's edge writes x-real-ip itself; the last x-forwarded-for entry is the one the nearest proxy added.
export const addressOf = (request: Request) =>
  request.headers.get("x-real-ip")?.trim() || request.headers.get("x-forwarded-for")?.split(",").pop()?.trim() || "unknown";

/** Answers a request for a picture: drawn once, then served from memory. */
export function sharePicture(request: Request, world: NatureWorldId | null, shape: Shape): Response {
  const asked = new URL(request.url).searchParams.get("a");
  // Anything but this world's own five answers gets the plain picture, so a made-up code is never a new drawing.
  const code = world && answersFor(world, asked) ? asked : null;
  const key = `${shape}/${world ?? "home"}/${code ?? ""}`;
  let picture = pictures.get(key);
  if (!picture) {
    const wait = renders.wait(addressOf(request));
    if (wait)
      return new Response("Too many requests", {
        status: 429,
        headers: { "Retry-After": String(wait), "Cache-Control": "no-store" }
      });
    picture = renderShareImage(world, shape, code);
    pictures.set(key, picture);
  }
  // Not immutable: a new release may redraw the same address.
  return new Response(new Uint8Array(picture), {
    headers: { "Content-Type": "image/jpeg", "Cache-Control": "public, max-age=86400" }
  });
}

export const isWorld = (id: string): id is NatureWorldId => Object.hasOwn(results, id);
