import { and, eq } from "drizzle-orm";
import { fail, handleError, ok } from "@/lib/api";
import { getDb } from "@/lib/db";
import { connections } from "@/lib/db/schema";
import { ownedConnectionsFilter, requireApiKey, requireScope } from "@/lib/developer";
import { serializeConnection } from "@/lib/public-api";

export const runtime = "nodejs";

export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { account, key } = await requireApiKey(req);
    requireScope(key, "connections:read");
    const { id } = await params;

    const [conn] = await getDb()
      .select()
      .from(connections)
      .where(and(eq(connections.id, id), await ownedConnectionsFilter(account.id)))
      .limit(1);

    if (!conn) return fail("Conexión no encontrada", 404);
    return ok({ data: serializeConnection(conn) });
  } catch (e) {
    return handleError(e);
  }
}
