import { desc, eq } from "drizzle-orm";
import { requireAccount } from "@/lib/auth";
import { fail, handleError, ok } from "@/lib/api";
import { getDb } from "@/lib/db";
import { alertDestinations } from "@/lib/db/schema";
import { encrypt } from "@/lib/crypto";
import { publicAlertDestination } from "@/lib/notifications";
import { isSafeHttpsUrl } from "@/lib/settings";

export const runtime = "nodejs";

export async function GET() {
  try {
    const account = await requireAccount();
    const rows = await getDb()
      .select()
      .from(alertDestinations)
      .where(eq(alertDestinations.accountId, account.id))
      .orderBy(desc(alertDestinations.createdAt));
    return ok({ data: rows.map(publicAlertDestination) });
  } catch (e) {
    return handleError(e);
  }
}

export async function POST(req: Request) {
  try {
    const account = await requireAccount();
    const body = await req.json().catch(() => ({}));
    const type = String(body.type || "slack").trim();
    if (!["slack", "webhook"].includes(type)) return fail("Tipo de destino inválido");
    const url = String(body.url || "").trim();
    if (!isSafeHttpsUrl(url)) return fail("La URL debe ser HTTPS y pública");
    const label = String(body.label || "").trim().slice(0, 80) || null;

    const [row] = await getDb()
      .insert(alertDestinations)
      .values({ accountId: account.id, type, label, urlEnc: encrypt(url) })
      .returning();
    return ok({ data: publicAlertDestination(row) }, 201);
  } catch (e) {
    return handleError(e);
  }
}
