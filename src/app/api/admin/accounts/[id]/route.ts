import { and, count, desc, eq } from "drizzle-orm";
import { isAdmin, requireAccount } from "@/lib/auth";
import { fail, handleError, ok } from "@/lib/api";
import { getDb } from "@/lib/db";
import { accounts, alerts, connections } from "@/lib/db/schema";
import { publicConnection } from "@/lib/connections";

export const runtime = "nodejs";

export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const me = await requireAccount();
    if (!isAdmin(me)) return fail("No autorizado", 403);

    const { id } = await params;
    const db = getDb();
    const [account] = await db.select().from(accounts).where(eq(accounts.id, id)).limit(1);
    if (!account) return fail("Cuenta no encontrada", 404);

    const conns = await db
      .select()
      .from(connections)
      .where(eq(connections.accountId, id))
      .orderBy(desc(connections.createdAt));
    const [open] = await db
      .select({ value: count() })
      .from(alerts)
      .where(and(eq(alerts.accountId, id), eq(alerts.status, "open")));

    return ok({
      account,
      connections: conns.map(publicConnection),
      stats: {
        total: conns.length,
        connected: conns.filter((c) => c.status === "connected").length,
        openAlerts: Number(open?.value ?? 0),
      },
      isAdmin: true,
    });
  } catch (e) {
    return handleError(e);
  }
}
