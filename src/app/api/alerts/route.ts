import { and, desc, eq } from "drizzle-orm";
import { isAdmin, requireAccount } from "@/lib/auth";
import { handleError, ok } from "@/lib/api";
import { getDb } from "@/lib/db";
import { accounts, alerts } from "@/lib/db/schema";

export const runtime = "nodejs";

export async function GET(req: Request) {
  try {
    const account = await requireAccount();
    const admin = isAdmin(account);
    const url = new URL(req.url);
    const status = url.searchParams.get("status") || "open";
    const connectionId = url.searchParams.get("connection_id");
    const all = admin && url.searchParams.get("scope") === "all";
    const db = getDb();

    if (all) {
      const rows = await db
        .select({ alert: alerts, accountEmail: accounts.email })
        .from(alerts)
        .leftJoin(accounts, eq(alerts.accountId, accounts.id))
        .where(eq(alerts.status, status))
        .orderBy(desc(alerts.createdAt))
        .limit(200);
      return ok({
        data: rows.map((r) => ({ ...r.alert, accountEmail: r.accountEmail })),
        isAdmin: true,
      });
    }

    const where = connectionId
      ? and(eq(alerts.accountId, account.id), eq(alerts.status, status), eq(alerts.connectionId, connectionId))
      : and(eq(alerts.accountId, account.id), eq(alerts.status, status));
    const rows = await db.select().from(alerts).where(where).orderBy(desc(alerts.createdAt)).limit(200);
    return ok({ data: rows, isAdmin: admin });
  } catch (e) {
    return handleError(e);
  }
}
