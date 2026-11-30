import { and, eq } from "drizzle-orm";
import { requireConnection } from "@/lib/auth";
import { fail, handleError, ok } from "@/lib/api";
import { getDb } from "@/lib/db";
import { templates } from "@/lib/db/schema";
import { getCredentials } from "@/lib/creds";
import { deleteTemplate } from "@/lib/meta";

export const runtime = "nodejs";

export async function DELETE(_req: Request, { params }: { params: Promise<{ id: string; name: string }> }) {
  try {
    const { id, name } = await params;
    const { conn } = await requireConnection(id);
    if (!conn.wabaId) return fail("Falta waba_id", 409);
    const cred = await getCredentials(conn);
    await deleteTemplate(cred.graph_api_base, cred.access_token, conn.wabaId, decodeURIComponent(name));
    await getDb()
      .delete(templates)
      .where(and(eq(templates.connectionId, conn.id), eq(templates.name, decodeURIComponent(name))));
    return ok({ deleted: true });
  } catch (e) {
    return handleError(e);
  }
}
