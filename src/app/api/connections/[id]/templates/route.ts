import { desc, eq } from "drizzle-orm";
import { requireConnection } from "@/lib/auth";
import { fail, handleError, ok } from "@/lib/api";
import { getDb } from "@/lib/db";
import { templates } from "@/lib/db/schema";
import { getCredentials } from "@/lib/creds";
import { createTemplate } from "@/lib/meta";
import { syncTemplates } from "@/lib/templates";

export const runtime = "nodejs";

export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params;
    const { conn } = await requireConnection(id);
    let synced = false;
    try {
      const cred = await getCredentials(conn);
      await syncTemplates(conn, cred.graph_api_base, cred.access_token);
      synced = true;
    } catch {
      // sin token o sin permisos: devolvemos cache
    }
    const rows = await getDb()
      .select()
      .from(templates)
      .where(eq(templates.connectionId, conn.id))
      .orderBy(desc(templates.lastSyncedAt));
    return ok({ data: rows, synced });
  } catch (e) {
    return handleError(e);
  }
}

export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params;
    const { conn } = await requireConnection(id);
    const body = await req.json().catch(() => ({}));
    if (!body.name || !body.language || !body.category || !Array.isArray(body.components)) {
      return fail("Faltan name, language, category o components");
    }
    if (!conn.wabaId) return fail("Falta waba_id", 409);
    const cred = await getCredentials(conn);
    const created = await createTemplate(cred.graph_api_base, cred.access_token, conn.wabaId, {
      name: body.name,
      language: body.language,
      category: body.category,
      components: body.components,
    });
    await syncTemplates(conn, cred.graph_api_base, cred.access_token);
    return ok({ created }, 201);
  } catch (e) {
    return handleError(e);
  }
}
