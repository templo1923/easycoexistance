import { count, eq } from "drizzle-orm";
import { handleError, ok } from "@/lib/api";
import { getDb } from "@/lib/db";
import { connections } from "@/lib/db/schema";
import { requireApiKey, requireScope, requireTenant } from "@/lib/developer";
import { serializeTenant } from "@/lib/public-api";

export const runtime = "nodejs";

export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { account, key } = await requireApiKey(req);
    requireScope(key, "tenants:read");
    const { id } = await params;
    const tenant = await requireTenant(account.id, id);

    const [row] = await getDb()
      .select({ total: count() })
      .from(connections)
      .where(eq(connections.tenantId, tenant.id));

    return ok({ data: { ...serializeTenant(tenant), connectionCount: Number(row?.total || 0) } });
  } catch (e) {
    return handleError(e);
  }
}
