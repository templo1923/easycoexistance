import { desc, eq } from "drizzle-orm";
import { isAdmin, requireAccount } from "@/lib/auth";
import { serializeConnectionEvent } from "@/lib/public-api";
import { handleError, ok } from "@/lib/api";
import { getDb } from "@/lib/db";
import { connectionEvents, connections } from "@/lib/db/schema";
import { ownedConnectionsFilter } from "@/lib/developer";

export const runtime = "nodejs";

export async function GET(req: Request) {
  try {
    const account = await requireAccount();
    const admin = isAdmin(account);
    const all = admin && new URL(req.url).searchParams.get("scope") === "all";

    const rows = await getDb()
      .select({
        id: connectionEvents.id,
        connectionId: connectionEvents.connectionId,
        type: connectionEvents.type,
        summary: connectionEvents.summary,
        occurredAt: connectionEvents.occurredAt,
        phone: connections.phone,
        displayName: connections.displayName,
      })
      .from(connectionEvents)
      .innerJoin(connections, eq(connectionEvents.connectionId, connections.id))
      .where(all ? undefined : await ownedConnectionsFilter(account.id))
      .orderBy(desc(connectionEvents.occurredAt))
      .limit(15);

    return ok({ data: rows.map(serializeConnectionEvent), isAdmin: admin });
  } catch (e) {
    return handleError(e);
  }
}
