import { imageResponse, isWorld, renderShareImage } from "@/lib/share-image";

export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!isWorld(id)) return new Response("Not found", { status: 404 });
  return imageResponse(renderShareImage(id, "story", new URL(request.url).searchParams.get("a")));
}
