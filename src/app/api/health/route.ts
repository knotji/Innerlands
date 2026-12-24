import { counts } from "@/lib/count";

export const dynamic = "force-dynamic";

/** The host asks here whether the app is up. `days` says how many came by and how many walks reached a world. */
export function GET() {
  return Response.json({ ok: true, days: counts() }, { headers: { "Cache-Control": "no-store" } });
}
