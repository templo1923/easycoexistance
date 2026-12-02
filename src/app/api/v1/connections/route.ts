import { and, desc, eq, type SQL } from "drizzle-orm";
import { handleError, ok } from "@/lib/api";
import { getDb } from "@/lib/db";
import { connections } from "@/lib/db/schema";
import {
  ownedConnectionsFilter,
  requireApiKey,
  requireScope,
  requireTenant,
} from "@/lib/developer";
import { serializeConnection } from "@/lib/public-api";

export const runtime = "nodejs";

export async function GET(req: Request) {
  try {
    const { account, key } = await requireApiKey(req);
    requireScope(key, "connections:read");

    const url = new URL(req.url);
    const tenantId = url.searchParams.get("tenant_id");
    const status = url.searchParams.get("status");
    const filters: SQL[] = [await ownedConnectionsFilter(account.id)];

    if (tenantId) {
      await requireTenant(account.id, tenantId);
      filters.push(eq(connections.tenantId, tenantId));
    }
    if (status) filters.push(eq(connections.status, status));

    const rows = await getDb()
      .select()
      .from(connections)
      .where(and(...filters))
      .orderBy(desc(connections.createdAt));

    return ok({ data: rows.map(serializeConnection), meta: { total: rows.length } });
  } catch (e) {
    return handleError(e);
  }
}
