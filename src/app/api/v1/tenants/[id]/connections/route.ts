import { desc, eq } from "drizzle-orm";
import { handleError, ok } from "@/lib/api";
import { getDb } from "@/lib/db";
import { connections } from "@/lib/db/schema";
import { requireApiKey, requireScope, requireTenant } from "@/lib/developer";
import { serializeConnection } from "@/lib/public-api";

export const runtime = "nodejs";

export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { account, key } = await requireApiKey(req);
    requireScope(key, "connections:read");
    const { id } = await params;
    const tenant = await requireTenant(account.id, id);

    const rows = await getDb()
      .select()
      .from(connections)
      .where(eq(connections.tenantId, tenant.id))
      .orderBy(desc(connections.createdAt));

    return ok({ data: rows.map(serializeConnection), meta: { total: rows.length } });
  } catch (e) {
    return handleError(e);
  }
}
