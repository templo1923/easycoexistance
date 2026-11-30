import { eq } from "drizzle-orm";
import { requireAccount } from "@/lib/auth";
import { fail, handleError, ok } from "@/lib/api";
import { getDb } from "@/lib/db";
import { connections } from "@/lib/db/schema";
import { easy } from "@/lib/easy";
import { easyToRow, makeExternalRef, recomputeAlerts } from "@/lib/connections";
import { encrypt } from "@/lib/crypto";

export const runtime = "nodejs";

export async function POST(req: Request) {
  try {
    const account = await requireAccount();
    const body = await req.json().catch(() => ({}));
    const sessionId: string | undefined = body.session;
    if (!sessionId) return fail("Falta session");

    const session = await easy.getSession(sessionId);
    if (session.status === "cancelled") return fail("La conexión fue cancelada", 400);
    if (session.status === "expired") return fail("La sesión expiró, vuelve a intentar", 400);

    const easyConnectionId = session.connection_id || body.connection_id;
    if (!easyConnectionId) return fail("La sesión aún no tiene connection_id", 409);

    const full = await easy.getConnection(easyConnectionId, true);
    const externalRef = session.external_ref || body.external_ref || makeExternalRef(account.id);

    const row = easyToRow(account.id, full, externalRef);
    const verifyToken: string | undefined = body.webhook_verify_token?.trim() || undefined;

    const [saved] = await getDb()
      .insert(connections)
      .values({
        ...row,
        easyConnectSessionId: sessionId,
        webhookVerifyTokenEnc: verifyToken ? encrypt(verifyToken) : null,
        webhookUrl: full.webhook_url || body.webhook_url || null,
      })
      .onConflictDoUpdate({
        target: connections.easyConnectionId,
        set: {
          ...row,
          webhookUrl: full.webhook_url || body.webhook_url || null,
          ...(verifyToken ? { webhookVerifyTokenEnc: encrypt(verifyToken) } : {}),
        },
      })
      .returning();

    await recomputeAlerts(saved);
    return ok({ connectionId: saved.id, connection: saved });
  } catch (e) {
    return handleError(e);
  }
}

export async function GET(req: Request) {
  try {
    await requireAccount();
    const sessionId = new URL(req.url).searchParams.get("session");
    if (!sessionId) return fail("Falta session");
    const session = await easy.getSession(sessionId);
    const existing = session.connection_id
      ? await getDb().select().from(connections).where(eq(connections.easyConnectionId, session.connection_id)).limit(1)
      : [];
    return ok({ session, connectionId: existing[0]?.id ?? null });
  } catch (e) {
    return handleError(e);
  }
}
