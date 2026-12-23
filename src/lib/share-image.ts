import path from "node:path";
import { createCanvas, GlobalFonts, type Canvas } from "@napi-rs/canvas";
import { results } from "@/data/quiz";
import { Land, paintGrain } from "@/lib/land";
import { decodeAnswers, getNatureResult } from "@/lib/personality";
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
  if (result) write(result.comfort, H * 0.795, 16.5, 400, 1.75, W - left * 2);
  context.globalAlpha = 0.75;
  write(`${siteName}  ${new URL(siteUrl).host}`, H - 34, 12.5, 400, 1, W - left * 2);
  return canvas.toBuffer("image/jpeg", 90);
}

export function imageResponse(picture: Buffer) {
  return new Response(new Uint8Array(picture), {
    headers: { "Content-Type": "image/jpeg", "Cache-Control": "public, max-age=86400" }
  });
}

export const isWorld = (id: string): id is NatureWorldId => Object.hasOwn(results, id);
