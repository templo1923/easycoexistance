import { requireConnection } from "@/lib/auth";
import { fail, handleError, ok } from "@/lib/api";
import { easy } from "@/lib/easy";
import { decrypt } from "@/lib/crypto";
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
    if (webhookUrl && !verifyToken) return fail("Falta verify_token guardado para reconectar", 409);

    const origin = process.env.APP_URL || new URL(_req.url).origin;
    const session = await easy.createSession({
      redirect_url: `${origin}/app/connect/return`,
      external_ref: conn.externalRef,
      webhook_url: webhookUrl,
      webhook_verify_token: verifyToken,
      channel: "whatsapp",
    });

    return ok({ url: session.url, sessionId: session.id, externalRef: conn.externalRef });
  } catch (e) {
    return handleError(e);
  }
}
