import { and, eq } from "drizzle-orm";
import { requireConnection } from "@/lib/auth";
import { fail, handleError, ok } from "@/lib/api";
import { getDb } from "@/lib/db";
import { templates } from "@/lib/db/schema";
import { getCredentials } from "@/lib/creds";
import { deleteTemplate } from "@/lib/meta";

export const runtime = "nodejs";

export async function DELETE(req: Request, { params }: { params: Promise<{ id: string; name: string }> }) {
  try {
    const { id, name } = await params;
    const language = new URL(req.url).searchParams.get("language");
    if (!language) return fail("Falta language");
    const decoded = decodeURIComponent(name);

    const { conn } = await requireConnection(id, { allowTenant: false });
    if (!conn.wabaId) return fail("Falta waba_id", 409);

    const db = getDb();
    const [tpl] = await db
      .select()
      .from(templates)
      .where(
        and(
          eq(templates.connectionId, conn.id),
          eq(templates.name, decoded),
          eq(templates.language, language)
        )
      )
      .limit(1);
    if (!tpl) return fail("Plantilla no encontrada", 404);

    const cred = await getCredentials(conn);
    await deleteTemplate(cred.graph_api_base, cred.access_token, conn.wabaId, {
      name: decoded,
      hsmId: tpl.metaTemplateId,
    });
    await db
      .delete(templates)
      .where(
        and(
          eq(templates.connectionId, conn.id),
          eq(templates.name, decoded),
          eq(templates.language, language)
        )
      );
    return ok({ deleted: true });
  } catch (e) {
    return handleError(e);
  }
}
