import { imageResponse, isWorld, renderShareImage } from "@/lib/share-image";

export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (id !== "home" && !isWorld(id)) return new Response("Not found", { status: 404 });
  const code = new URL(request.url).searchParams.get("a");
  return imageResponse(renderShareImage(id === "home" ? null : id, "link", code));
}
