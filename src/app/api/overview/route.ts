import { and, count, eq, inArray, or } from "drizzle-orm";
import { isAdmin, requireAccount } from "@/lib/auth";
import { handleError, ok } from "@/lib/api";
import { getDb } from "@/lib/db";
import { alerts, connections } from "@/lib/db/schema";
import { ownedConnectionIds, ownedConnectionsFilter } from "@/lib/developer";

export const runtime = "nodejs";

export async function GET(req: Request) {
  try {
    const account = await requireAccount();
    const admin = isAdmin(account);
    const all = admin && new URL(req.url).searchParams.get("scope") === "all";
    const db = getDb();
    const rows = all
      ? await db.select().from(connections)
      : await db.select().from(connections).where(await ownedConnectionsFilter(account.id));

    const by = (fn: (c: (typeof rows)[number]) => boolean) => rows.filter(fn).length;
    const ids = all ? [] : await ownedConnectionIds(account.id);
    const [openAlerts] = all
      ? await db.select({ value: count() }).from(alerts).where(eq(alerts.status, "open"))
      : await db
          .select({ value: count() })
          .from(alerts)
          .where(
            and(
              eq(alerts.status, "open"),
              or(eq(alerts.accountId, account.id), ids.length ? inArray(alerts.connectionId, ids) : undefined)
            )
          );

    return ok({
      total: rows.length,
      connected: by((c) => c.status === "connected"),
      green: by((c) => c.qualityRating === "GREEN"),
      yellow: by((c) => c.qualityRating === "YELLOW"),
      red: by((c) => c.qualityRating === "RED"),
      blocked: by((c) => c.sendingHealth === "BLOCKED"),
      tokenMissing: by((c) => !c.tokenReady),
      openAlerts: Number(openAlerts?.value ?? 0),
      isAdmin: admin,
      scope: all ? "all" : "mine",
    });
  } catch (e) {
    return handleError(e);
  }
}
