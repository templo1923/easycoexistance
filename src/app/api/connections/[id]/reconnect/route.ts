import { requireConnection } from "@/lib/auth";
import { fail, handleError, ok } from "@/lib/api";
import { easy } from "@/lib/easy";
import { decrypt } from "@/lib/crypto";
import { startOpenBspConnect } from "@/lib/openbsp-connect";
import { withWebhookSecret } from "@/lib/webhook";

export const runtime = "nodejs";

export async function POST(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params;
    const { conn } = await requireConnection(id, { allowTenant: false });
    if (!conn.externalRef) return fail("La conexión no tiene external_ref", 409);

    const verifyToken = conn.webhookVerifyTokenEnc ? decrypt(conn.webhookVerifyTokenEnc) : undefined;
    const secret = conn.webhookSecretEnc ? decrypt(conn.webhookSecretEnc) : null;
    const webhookUrl = conn.webhookUrl ? withWebhookSecret(conn.webhookUrl, secret) : undefined;

    if (conn.provider === "openbsp") {
      if (!webhookUrl || !verifyToken) {
        return fail("Falta webhook o verify_token guardado para reconectar", 409);
      }
      const { session, url } = await startOpenBspConnect({
        accountId: conn.accountId,
        tenantId: conn.tenantId,
        connectionId: conn.id,
        externalRef: conn.externalRef,
        service: conn.openbspService || "whatsapp",
        name: conn.displayName || conn.phone || "Coexis",
        webhookUrl,
        verifyToken,
      });
      return ok({ url, sessionId: session.id, externalRef: conn.externalRef, completion: "poll" });
    }

    if (webhookUrl && !verifyToken) return fail("Falta verify_token guardado para reconectar", 409);

    const origin = process.env.APP_URL || new URL(_req.url).origin;
    const session = await easy.createSession({
      redirect_url: `${origin}/app/connect/return`,
      external_ref: conn.externalRef,
      webhook_url: webhookUrl,
      webhook_verify_token: verifyToken,
      channel: "whatsapp",
    });

    return ok({ url: session.url, sessionId: session.id, externalRef: conn.externalRef, completion: "return" });
  } catch (e) {
    return handleError(e);
  }
}
