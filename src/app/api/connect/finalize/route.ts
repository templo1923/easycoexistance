import { and, eq } from "drizzle-orm";
import { requireAccount } from "@/lib/auth";
import { fail, handleError, ok } from "@/lib/api";
import { getDb } from "@/lib/db";
import { connections } from "@/lib/db/schema";
import { easy } from "@/lib/easy";
import { easyToRow, ownsExternalRef, publicConnection, recomputeAlerts } from "@/lib/connections";
import { decrypt, encrypt } from "@/lib/crypto";
import { getOpenBspConnectStatus } from "@/lib/openbsp-connect";
import { isValidWebhookUrl, stripWebhookSecret } from "@/lib/webhook";
import { emitConnectionLifecycle } from "@/lib/notifications";

export const runtime = "nodejs";

export async function POST(req: Request) {
  try {
    const account = await requireAccount();
    const body = await req.json().catch(() => ({}));
    const sessionId: string | undefined = body.session;
    if (!sessionId) return fail("Falta session");

    if (body.completion === "poll" || body.provider === "openbsp") {
      const status = await getOpenBspConnectStatus({ accountId: account.id, sessionId });
      if (!status) return fail("Sesión no encontrada", 404);
      if (status.connectionId && status.connection) {
        return ok({
          connectionId: status.connectionId,
          connection: publicConnection(status.connection),
        });
      }
      if (status.expired) return fail("La sesión expiró, vuelve a intentar", 400);
      return fail("La conexión aún no se completó", 409, { pending: true });
    }

    const session = await easy.getSession(sessionId);
    if (session.status === "cancelled") return fail("La conexión fue cancelada", 400);
    if (session.status === "expired") return fail("La sesión expiró, vuelve a intentar", 400);

    const externalRef = session.external_ref || body.external_ref;
    const db = getDb();
    const [existingByRef] = externalRef
      ? await db
          .select()
          .from(connections)
          .where(and(eq(connections.externalRef, externalRef), eq(connections.accountId, account.id)))
          .limit(1)
      : [];
    if (!ownsExternalRef(account.id, externalRef) && !existingByRef) {
      return fail("Esta sesión no pertenece a tu cuenta", 403);
    }

    const easyConnectionId = session.connection_id || body.connection_id;
    if (!easyConnectionId) return fail("La sesión aún no tiene connection_id", 409);

    const [owned] = await db
      .select()
      .from(connections)
      .where(eq(connections.easyConnectionId, easyConnectionId))
      .limit(1);
    if (owned && owned.accountId !== account.id) {
      return fail("Ese número ya está vinculado a otra cuenta", 409);
    }
    const existing = owned?.accountId === account.id ? owned : existingByRef;

    const bodyWebhookUrl = String(body.webhook_url || "").trim();
    if (bodyWebhookUrl && !isValidWebhookUrl(bodyWebhookUrl)) {
      return fail("La URL del webhook no es válida", 400);
    }

    let verifyToken = String(body.webhook_verify_token || "").trim();
    if (!verifyToken && existing?.webhookVerifyTokenEnc) {
      try {
        verifyToken = decrypt(existing.webhookVerifyTokenEnc);
      } catch {
        verifyToken = "";
      }
    }
    if (!verifyToken) {
      return fail("No se pudo recuperar el verify token. Vuelve a iniciar la conexión.", 409);
    }

    const full = await easy.getConnection(easyConnectionId, true);
    const row = easyToRow(account.id, full, externalRef);
    const webhookUrl = stripWebhookSecret(full.webhook_url || bodyWebhookUrl || existing?.webhookUrl || null);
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
          easyConnectSessionId: sessionId,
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
    const url = new URL(req.url);
    const sessionId = url.searchParams.get("session");
    if (!sessionId) return fail("Falta session");

    if (url.searchParams.get("completion") === "poll" || url.searchParams.get("provider") === "openbsp") {
      const status = await getOpenBspConnectStatus({ accountId: account.id, sessionId });
      if (!status) return fail("Sesión no encontrada", 404);
      return ok({
        pending: status.pending,
        expired: status.expired,
        connectionId: status.connectionId,
      });
    }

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
    return ok({ session: { status: session.status }, connectionId: existing[0]?.id ?? null });
  } catch (e) {
    return handleError(e);
  }
}
