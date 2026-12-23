import { requireConnection } from "@/lib/auth";
import { handleError, ok } from "@/lib/api";
import { publicConnection } from "@/lib/connections";
import { easy } from "@/lib/easy";
import { getDb } from "@/lib/db";
import { connections } from "@/lib/db/schema";
import { eq } from "drizzle-orm";

export const runtime = "nodejs";

export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params;
    const { conn, viaTenant, isAdmin } = await requireConnection(id);
    return ok({
      connection: {
        ...publicConnection(conn),
        access: isAdmin ? "admin" : viaTenant ? "tenant" : "owner",
      },
    });
  } catch (e) {
    return handleError(e);
  }
}

export async function DELETE(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params;
    const { conn } = await requireConnection(id, { allowTenant: false });
    if (conn.provider !== "openbsp" && conn.easyConnectionId) {
      await easy.deleteConnection(conn.easyConnectionId).catch(() => undefined);
    }
    await getDb().delete(connections).where(eq(connections.id, conn.id));
    return ok({ removed: true });
  } catch (e) {
    return handleError(e);
  }
}
