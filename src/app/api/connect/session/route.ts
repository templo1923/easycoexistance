import { requireAccount } from "@/lib/auth";
import { fail, handleError, ok } from "@/lib/api";
import { easy } from "@/lib/easy";
import { makeExternalRef } from "@/lib/connections";
import { isValidWebhookUrl, MAX_WEBHOOK_URL_LENGTH, MIN_VERIFY_TOKEN_LENGTH } from "@/lib/webhook";

export const runtime = "nodejs";

export async function POST(req: Request) {
  try {
    const account = await requireAccount();
    const body = await req.json().catch(() => ({}));
    const webhookUrl = String(body.webhook_url || "").trim();
    const verifyToken = String(body.webhook_verify_token || "").trim();

    if (!webhookUrl) return fail("Falta la URL HTTPS de tu panel (webhook).");
    if (webhookUrl.length > MAX_WEBHOOK_URL_LENGTH) {
      return fail(`La URL del webhook no puede superar ${MAX_WEBHOOK_URL_LENGTH} caracteres.`);
    }
    if (!isValidWebhookUrl(webhookUrl)) {
      return fail("La URL del webhook debe ser HTTPS, pública y válida.");
    }
    if (verifyToken.length < MIN_VERIFY_TOKEN_LENGTH) {
      return fail(`El verify token debe tener al menos ${MIN_VERIFY_TOKEN_LENGTH} caracteres.`);
    }
    if (verifyToken.length > 256) return fail("El verify token es demasiado largo.");

    const origin = process.env.APP_URL || new URL(req.url).origin;
    const externalRef = makeExternalRef(account.id);

    const session = await easy.createSession({
      redirect_url: `${origin}/app/connect/return`,
      external_ref: externalRef,
      partner_name: process.env.PARTNER_NAME || account.name || undefined,
      webhook_url: webhookUrl,
      webhook_verify_token: verifyToken,
      channel: "whatsapp",
    });

    return ok({ url: session.url, sessionId: session.id, externalRef });
  } catch (e) {
    return handleError(e);
  }
}
