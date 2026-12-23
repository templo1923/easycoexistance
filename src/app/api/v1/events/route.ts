import { and, desc, eq, type SQL } from "drizzle-orm";
import { serializeConnectionEvent } from "@/lib/public-api";
import { handleError, ok } from "@/lib/api";
import { getDb } from "@/lib/db";
import { connectionEvents, connections } from "@/lib/db/schema";
import {
  ownedConnectionsFilter,
  requireApiKey,
  requireScope,
  requireTenant,
} from "@/lib/developer";

export const runtime = "nodejs";

export async function GET(req: Request) {
  try {
    const { account, key } = await requireApiKey(req);
    requireScope(key, "events:read");

    const url = new URL(req.url);
    const connectionId = url.searchParams.get("connection_id");
    const tenantId = url.searchParams.get("tenant_id");
    const limit = Math.min(Math.max(Number(url.searchParams.get("limit")) || 50, 1), 200);

    const filters: SQL[] = [await ownedConnectionsFilter(account.id)];
    if (tenantId) {
      await requireTenant(account.id, tenantId);
      filters.push(eq(connections.tenantId, tenantId));
    }
    if (connectionId) filters.push(eq(connections.id, connectionId));

    const rows = await getDb()
      .select({
        id: connectionEvents.id,
        connectionId: connectionEvents.connectionId,
        type: connectionEvents.type,
        summary: connectionEvents.summary,
        occurredAt: connectionEvents.occurredAt,
      })
      .from(connectionEvents)
      .innerJoin(connections, eq(connectionEvents.connectionId, connections.id))
      .where(and(...filters))
      .orderBy(desc(connectionEvents.occurredAt))
      .limit(limit);

    return ok({ data: rows.map(serializeConnectionEvent), meta: { total: rows.length } });
  } catch (e) {
    return handleError(e);
  }
}
