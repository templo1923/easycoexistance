import { desc, eq } from "drizzle-orm";
import { requireConnection } from "@/lib/auth";
import { handleError, ok } from "@/lib/api";
import { getDb } from "@/lib/db";
import { templates } from "@/lib/db/schema";
import { getCredentials } from "@/lib/creds";
import { syncTemplates } from "@/lib/templates";

export const runtime = "nodejs";

export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params;
    const { conn } = await requireConnection(id);
    let synced = false;
    let syncError: string | null = null;
    try {
      const cred = await getCredentials(conn);
      await syncTemplates(conn, cred.graph_api_base, cred.access_token);
      synced = true;
    } catch (e) {
      // sin token o sin permisos: devolvemos cache
      syncError = (e as Error).message || "No se pudo sincronizar con Meta.";
    }
    const rows = await getDb()
      .select()
      .from(templates)
      .where(eq(templates.connectionId, conn.id))
      .orderBy(desc(templates.lastSyncedAt));
    return ok({ data: rows, synced, error: syncError });
  } catch (e) {
    return handleError(e);
  }
}
