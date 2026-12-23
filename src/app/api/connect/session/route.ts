import { requireAccount } from "@/lib/auth";
import { fail, handleError, ok } from "@/lib/api";
import { easy } from "@/lib/easy";
import { makeExternalRef } from "@/lib/connections";
import { startOpenBspConnect } from "@/lib/openbsp-connect";
import { isValidWebhookUrl, MAX_WEBHOOK_URL_LENGTH, MIN_VERIFY_TOKEN_LENGTH } from "@/lib/webhook";

export const runtime = "nodejs";

function parseProvider(value: unknown) {
  const provider = String(value || "easy").trim().toLowerCase();
  return provider === "openbsp" ? "openbsp" : provider === "easy" || !provider ? "easy" : null;
}

export async function POST(req: Request) {
  try {
    const account = await requireAccount();
    const body = await req.json().catch(() => ({}));
    const provider = parseProvider(body.provider);
    if (!provider) return fail("provider debe ser easy u openbsp");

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

    const externalRef = makeExternalRef(account.id);

    if (provider === "openbsp") {
      const service = String(body.service || "whatsapp").trim().toLowerCase() || "whatsapp";
      if (service !== "whatsapp") {
        return fail("Por ahora OpenBSP solo está habilitado para WhatsApp.", 400);
      }
      const { session, url } = await startOpenBspConnect({
        accountId: account.id,
        externalRef,
        service,
        name: account.name || "Coexis",
        webhookUrl,
        verifyToken,
      });
      return ok({ url, sessionId: session.id, externalRef, provider });
    }

    const origin = process.env.APP_URL || new URL(req.url).origin;

    const session = await easy.createSession({
      redirect_url: `${origin}/app/connect/return`,
      external_ref: externalRef,
      partner_name: process.env.PARTNER_NAME || account.name || undefined,
      webhook_url: webhookUrl,
      webhook_verify_token: verifyToken,
      channel: "whatsapp",
    });

    return ok({ url: session.url, sessionId: session.id, externalRef, provider });
  } catch (e) {
    return handleError(e);
  }
}
