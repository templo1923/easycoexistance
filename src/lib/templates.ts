import { eq } from "drizzle-orm";
import { getDb } from "@/lib/db";
import { templates } from "@/lib/db/schema";
import type { Connection } from "@/lib/db/schema";
import { listTemplates } from "@/lib/meta";

export async function syncTemplates(conn: Connection, base: string, token: string) {
  const res = await listTemplates(base, token, conn.wabaId!);
  const db = getDb();
  for (const t of res.data || []) {
    await db
      .insert(templates)
      .values({
        connectionId: conn.id,
        wabaId: conn.wabaId!,
        metaTemplateId: t.id,
        name: t.name,
        language: t.language,
        category: t.category,
        status: t.status,
        qualityScore: t.quality_score?.score ?? null,
        rejectedReason: t.rejected_reason ?? null,
        components: t.components ?? null,
        lastSyncedAt: new Date(),
      })
      .onConflictDoUpdate({
        target: [templates.connectionId, templates.name, templates.language],
        set: {
          metaTemplateId: t.id,
          category: t.category,
          status: t.status,
          qualityScore: t.quality_score?.score ?? null,
          rejectedReason: t.rejected_reason ?? null,
          components: t.components ?? null,
          lastSyncedAt: new Date(),
        },
      });
  }
  return (res.data || []).length;
}
