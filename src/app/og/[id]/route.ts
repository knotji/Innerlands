import { isWorld, sharePicture } from "@/lib/share-image";

export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (id !== "home" && !isWorld(id)) return new Response("Not found", { status: 404 });
  return sharePicture(request, id === "home" ? null : id, "link");
}
