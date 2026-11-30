import { and, desc, eq } from "drizzle-orm";
import { requireAccount } from "@/lib/auth";
import { handleError, ok } from "@/lib/api";
import { getDb } from "@/lib/db";
import { alerts } from "@/lib/db/schema";

export const runtime = "nodejs";

export async function GET(req: Request) {
  try {
    const account = await requireAccount();
    const url = new URL(req.url);
    const status = url.searchParams.get("status") || "open";
    const connectionId = url.searchParams.get("connection_id");
    const db = getDb();
    const where = connectionId
      ? and(eq(alerts.accountId, account.id), eq(alerts.status, status), eq(alerts.connectionId, connectionId))
      : and(eq(alerts.accountId, account.id), eq(alerts.status, status));
    const rows = await db.select().from(alerts).where(where).orderBy(desc(alerts.createdAt)).limit(200);
    return ok({ data: rows });
  } catch (e) {
    return handleError(e);
  }
}
