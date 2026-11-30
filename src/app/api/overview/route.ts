import { and, count, eq } from "drizzle-orm";
import { requireAccount } from "@/lib/auth";
import { handleError, ok } from "@/lib/api";
import { getDb } from "@/lib/db";
import { alerts, connections } from "@/lib/db/schema";

export const runtime = "nodejs";

export async function GET() {
  try {
    const account = await requireAccount();
    const db = getDb();
    const rows = await db.select().from(connections).where(eq(connections.accountId, account.id));

    const by = (fn: (c: (typeof rows)[number]) => boolean) => rows.filter(fn).length;
    const [openAlerts] = await db
      .select({ value: count() })
      .from(alerts)
      .where(and(eq(alerts.accountId, account.id), eq(alerts.status, "open")));

    return ok({
      total: rows.length,
      connected: by((c) => c.status === "connected"),
      green: by((c) => c.qualityRating === "GREEN"),
      yellow: by((c) => c.qualityRating === "YELLOW"),
      red: by((c) => c.qualityRating === "RED"),
      blocked: by((c) => c.sendingHealth === "BLOCKED"),
      tokenMissing: by((c) => !c.tokenReady),
      openAlerts: Number(openAlerts?.value ?? 0),
    });
  } catch (e) {
    return handleError(e);
  }
}
