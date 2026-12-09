export const dynamic = "force-dynamic";

// Lightweight health endpoint; the multiplayer prototype stores rooms in server memory.
export async function GET() {
  return Response.json({ ok: true, service: "dragoncraft" });
}
