import { desc, eq } from "drizzle-orm";
import { requireConnection } from "@/lib/auth";
import { handleError, ok } from "@/lib/api";
import { getDb } from "@/lib/db";
import { connectionEvents } from "@/lib/db/schema";
import { syncTimeline } from "@/lib/connections";

export const runtime = "nodejs";

export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params;
    const { conn } = await requireConnection(id);
    await syncTimeline(conn).catch(() => undefined);
    const rows = await getDb()
      .select()
      .from(connectionEvents)
      .where(eq(connectionEvents.connectionId, conn.id))
      .orderBy(desc(connectionEvents.occurredAt))
      .limit(100);
    return ok({ data: rows });
  } catch (e) {
    return handleError(e);
  }
}
