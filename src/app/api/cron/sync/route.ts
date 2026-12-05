import { eq } from "drizzle-orm";
import { handleError, ok } from "@/lib/api";
import { getDb } from "@/lib/db";
import { connections } from "@/lib/db/schema";
import { syncConnection, syncTimeline } from "@/lib/connections";

export const runtime = "nodejs";
export const maxDuration = 60;

export async function GET(req: Request) {
  try {
    const secret = process.env.CRON_SECRET;
    if (!secret) return new Response("CRON_SECRET no configurado", { status: 503 });
    const auth = req.headers.get("authorization");
    const q = new URL(req.url).searchParams.get("secret");
    if (auth !== `Bearer ${secret}` && q !== secret) {
      return new Response("No autorizado", { status: 401 });
    }
    const db = getDb();
    const rows = await db.select().from(connections).limit(200);
    let synced = 0;
    for (const conn of rows) {
      try {
        const updated = await syncConnection(conn);
        await syncTimeline(updated).catch(() => undefined);
        synced += 1;
      } catch {
        // seguimos con las demás
      }
    }
    return ok({ synced, total: rows.length });
  } catch (e) {
    return handleError(e);
  }
}
