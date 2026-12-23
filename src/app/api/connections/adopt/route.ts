import { eq } from "drizzle-orm";
import { isAdmin, requireAccount } from "@/lib/auth";
import { fail, handleError, ok } from "@/lib/api";
import { getDb } from "@/lib/db";
import { connections } from "@/lib/db/schema";
import { newWhatsAppConnector } from "@/lib/whatsapp-connector";
import { easy } from "@/lib/easy";
import { easyToRow, makeExternalRef, ownsExternalRef, recomputeAlerts } from "@/lib/connections";

export const runtime = "nodejs";

export async function POST() {
  try {
    const account = await requireAccount();
    if (newWhatsAppConnector() !== "easy") return fail("Importación no disponible", 404);
    const admin = isAdmin(account);
    const db = getDb();
    const existing = await db
      .select({ easyConnectionId: connections.easyConnectionId })
      .from(connections)
      .where(eq(connections.accountId, account.id));
    const known = new Set(existing.map((r) => r.easyConnectionId));

    const list = await easy.listConnections();
    let imported = 0;
    for (const c of list.data || []) {
      if (known.has(c.id)) continue;
      if (!admin && !ownsExternalRef(account.id, c.external_ref)) continue;

      const externalRef = c.external_ref || makeExternalRef(account.id);
      const [saved] = await db
        .insert(connections)
        .values(easyToRow(account.id, c, externalRef))
        .onConflictDoNothing()
        .returning();
      if (saved) {
        imported += 1;
        await recomputeAlerts(saved);
      }
    }
    return ok({ imported });
  } catch (e) {
    return handleError(e);
  }
}
