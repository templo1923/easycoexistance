import { and, eq } from "drizzle-orm";
import { requireAccount } from "@/lib/auth";
import { fail, handleError, ok } from "@/lib/api";
import { getDb } from "@/lib/db";
import { connections } from "@/lib/db/schema";
import { easy } from "@/lib/easy";
import { easyToRow, ownsExternalRef, publicConnection, recomputeAlerts } from "@/lib/connections";
import { encrypt } from "@/lib/crypto";
import { isValidWebhookUrl, stripWebhookSecret } from "@/lib/webhook";
import { emitConnectionLifecycle } from "@/lib/notifications";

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

    const externalRef = session.external_ref || body.external_ref;
    if (!ownsExternalRef(account.id, externalRef)) {
      return fail("Esta sesión no pertenece a tu cuenta", 403);
    }

    const easyConnectionId = session.connection_id || body.connection_id;
    if (!easyConnectionId) return fail("La sesión aún no tiene connection_id", 409);

    const db = getDb();
    const [owned] = await db
      .select({ id: connections.id, accountId: connections.accountId })
      .from(connections)
      .where(eq(connections.easyConnectionId, easyConnectionId))
      .limit(1);
    if (owned && owned.accountId !== account.id) {
      return fail("Ese número ya está vinculado a otra cuenta", 409);
    }

    const bodyWebhookUrl = String(body.webhook_url || "").trim();
    if (bodyWebhookUrl && !isValidWebhookUrl(bodyWebhookUrl)) {
      return fail("La URL del webhook no es válida", 400);
    }

    const verifyToken = String(body.webhook_verify_token || "").trim();
    if (!verifyToken) {
      return fail("No se pudo recuperar el verify token. Vuelve a iniciar la conexión.", 409);
    }

    const full = await easy.getConnection(easyConnectionId, true);
    const row = easyToRow(account.id, full, externalRef);
    const webhookUrl = stripWebhookSecret(full.webhook_url || bodyWebhookUrl || null);
    if (!webhookUrl) {
      return fail("No se pudo aplicar el webhook al número. Vuelve a iniciar la conexión.", 409);
    }

    const [saved] = await db
      .insert(connections)
      .values({
        ...row,
        easyConnectSessionId: sessionId,
        webhookVerifyTokenEnc: encrypt(verifyToken),
        webhookUrl,
      })
      .onConflictDoUpdate({
        target: connections.easyConnectionId,
        set: {
          ...row,
          webhookUrl,
          webhookVerifyTokenEnc: encrypt(verifyToken),
        },
      })
      .returning();

    await recomputeAlerts(saved);
    await emitConnectionLifecycle(saved, "connection.connected").catch(() => {});
    return ok({ connectionId: saved.id, connection: publicConnection(saved) });
  } catch (e) {
    return handleError(e);
  }
}

export async function GET(req: Request) {
  try {
    const account = await requireAccount();
    const sessionId = new URL(req.url).searchParams.get("session");
    if (!sessionId) return fail("Falta session");
    const session = await easy.getSession(sessionId);
    if (!ownsExternalRef(account.id, session.external_ref)) {
      return fail("Esta sesión no pertenece a tu cuenta", 403);
    }
    const existing = session.connection_id
      ? await getDb()
          .select()
          .from(connections)
          .where(and(eq(connections.easyConnectionId, session.connection_id), eq(connections.accountId, account.id)))
          .limit(1)
      : [];
    return ok({ session, connectionId: existing[0]?.id ?? null });
  } catch (e) {
    return handleError(e);
  }
}
