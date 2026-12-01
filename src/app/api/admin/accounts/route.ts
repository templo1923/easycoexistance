import { desc, eq } from "drizzle-orm";
import { isAdmin, requireAccount } from "@/lib/auth";
import { fail, handleError, ok } from "@/lib/api";
import { getDb } from "@/lib/db";
import { accounts, alerts, connections } from "@/lib/db/schema";

export const runtime = "nodejs";

export async function GET(req: Request) {
  try {
    const me = await requireAccount();
    if (!isAdmin(me)) return fail("No autorizado", 403);

    const filter = new URL(req.url).searchParams.get("filter") || "all";
    const db = getDb();

    const rows = await db.select().from(accounts).orderBy(desc(accounts.createdAt));
    const connRows = await db
      .select({ accountId: connections.accountId, status: connections.status, lastSyncedAt: connections.lastSyncedAt })
      .from(connections);
    const alertRows = await db
      .select({ accountId: alerts.accountId })
      .from(alerts)
      .where(eq(alerts.status, "open"));

    const stats = new Map<string, { total: number; connected: number; last: Date | null }>();
    for (const c of connRows) {
      const s = stats.get(c.accountId) ?? { total: 0, connected: 0, last: null };
      s.total += 1;
      if (c.status === "connected") s.connected += 1;
      if (c.lastSyncedAt && (!s.last || c.lastSyncedAt > s.last)) s.last = c.lastSyncedAt;
      stats.set(c.accountId, s);
    }
    const alertsBy = new Map<string, number>();
    for (const a of alertRows) alertsBy.set(a.accountId, (alertsBy.get(a.accountId) || 0) + 1);

    let data = rows.map((a) => {
      const s = stats.get(a.id) ?? { total: 0, connected: 0, last: null };
      return {
        ...a,
        connections: s.total,
        connected: s.connected,
        openAlerts: alertsBy.get(a.id) || 0,
        lastSyncedAt: s.last,
      };
    });
    if (filter === "with") data = data.filter((a) => a.connections > 0);
    if (filter === "without") data = data.filter((a) => a.connections === 0);

    return ok({ data, isAdmin: true });
  } catch (e) {
    return handleError(e);
  }
}
