import { eq } from "drizzle-orm";
import { requireAccount } from "@/lib/auth";
import { fail, handleError, ok } from "@/lib/api";
import { getDb } from "@/lib/db";
import { connections, onboardingLinks } from "@/lib/db/schema";
import { easy } from "@/lib/easy";
import { easyToRow, publicConnection, recomputeAlerts } from "@/lib/connections";
import { findOnboardingLink, linkIsExpired } from "@/lib/developer";
import { getOpenBspConnectStatus } from "@/lib/openbsp-connect";
import { stripWebhookSecret } from "@/lib/webhook";
import { emitConnectionLifecycle } from "@/lib/notifications";

export const runtime = "nodejs";

export async function POST(req: Request, { params }: { params: Promise<{ token: string }> }) {
  try {
    const account = await requireAccount();
    const { token } = await params;
    const found = await findOnboardingLink(token);
    if (!found) return fail("Enlace no encontrado", 404);
    const { link } = found;
    if (linkIsExpired(link)) return fail("Este enlace expiró", 410);

    if (link.usedAt) {
      if (!link.connectionId) return fail("Este enlace ya fue utilizado", 410);
      const [existing] = await getDb()
        .select()
        .from(connections)
        .where(eq(connections.id, link.connectionId))
        .limit(1);
      if (!existing || existing.accountId !== account.id) {
        return fail("Este enlace ya fue utilizado", 410);
      }
      return ok({ connectionId: existing.id, connection: publicConnection(existing) });
    }

    if (link.provider === "openbsp") {
      const sessionId = link.pendingSessionId;
      if (!sessionId) return fail("Primero inicia la conexión", 409);
      const status = await getOpenBspConnectStatus({
        sessionId,
        onboardingLinkId: link.id,
      });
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

    const body = await req.json().catch(() => ({}));
    const sessionId = String(body.session || "").trim();
    if (!sessionId) return fail("Falta session");
    if (link.pendingSessionId && link.pendingSessionId !== sessionId) {
      return fail("La sesión no coincide con este enlace", 403);
    }

    const session = await easy.getSession(sessionId);
    if (session.status === "cancelled") return fail("La conexión fue cancelada");
    if (session.status === "expired") return fail("La sesión expiró, vuelve a intentar");
    if (!link.pendingExternalRef || session.external_ref !== link.pendingExternalRef) {
      return fail("Esta sesión no pertenece al enlace", 403);
    }

    const easyConnectionId = session.connection_id || String(body.connection_id || "");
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

    const full = await easy.getConnection(easyConnectionId, true);
    const row = easyToRow(account.id, full, link.pendingExternalRef);
    const webhookUrl = stripWebhookSecret(full.webhook_url || link.webhookUrl || null);

    const [saved] = await db
      .insert(connections)
      .values({
        ...row,
        tenantId: link.tenantId,
        easyConnectSessionId: sessionId,
        webhookUrl,
        webhookVerifyTokenEnc: link.webhookVerifyTokenEnc,
      })
      .onConflictDoUpdate({
        target: connections.easyConnectionId,
        set: {
          ...row,
          tenantId: link.tenantId,
          webhookUrl,
          ...(link.webhookVerifyTokenEnc
            ? { webhookVerifyTokenEnc: link.webhookVerifyTokenEnc }
            : {}),
        },
      })
      .returning();

    await db
      .update(onboardingLinks)
      .set({ usedAt: new Date(), connectionId: saved.id })
      .where(eq(onboardingLinks.id, link.id));

    await recomputeAlerts(saved);
    await emitConnectionLifecycle(saved, "connection.connected").catch(() => {});
    return ok({ connectionId: saved.id, connection: publicConnection(saved) });
  } catch (e) {
    return handleError(e);
  }
}

export async function GET(req: Request, { params }: { params: Promise<{ token: string }> }) {
  try {
    await requireAccount();
    const { token } = await params;
    const found = await findOnboardingLink(token);
    if (!found) return fail("Enlace no encontrado", 404);
    const { link } = found;

    if (link.usedAt && link.connectionId) {
      const [existing] = await getDb()
        .select()
        .from(connections)
        .where(eq(connections.id, link.connectionId))
        .limit(1);
      return ok({
        pending: false,
        expired: false,
        connectionId: existing?.id ?? link.connectionId,
        provider: link.provider,
      });
    }

    if (link.provider !== "openbsp") {
      return ok({ pending: true, expired: false, connectionId: null, provider: link.provider });
    }

    const url = new URL(req.url);
    const sessionId = url.searchParams.get("session") || link.pendingSessionId;
    if (!sessionId) return ok({ pending: true, expired: false, connectionId: null, provider: "openbsp" });
    const status = await getOpenBspConnectStatus({
      sessionId,
      onboardingLinkId: link.id,
    });
    if (!status) return fail("Sesión no encontrada", 404);
    return ok({
      pending: status.pending,
      expired: status.expired,
      connectionId: status.connectionId,
      provider: "openbsp",
    });
  } catch (e) {
    return handleError(e);
  }
}
