import { eq } from "drizzle-orm";
import { requireAccount } from "@/lib/auth";
import { fail, handleError, ok } from "@/lib/api";
import { getDb } from "@/lib/db";
import { onboardingLinks } from "@/lib/db/schema";
import { easy } from "@/lib/easy";
import { makeExternalRef } from "@/lib/connections";
import { decrypt, encrypt } from "@/lib/crypto";
import { findOnboardingLink, linkIsExpired } from "@/lib/developer";
import { startOpenBspConnect } from "@/lib/openbsp-connect";
import { isValidWebhookUrl, MAX_WEBHOOK_URL_LENGTH, MIN_VERIFY_TOKEN_LENGTH } from "@/lib/webhook";

export const runtime = "nodejs";

export async function POST(req: Request, { params }: { params: Promise<{ token: string }> }) {
  try {
    const account = await requireAccount();
    const { token } = await params;
    const found = await findOnboardingLink(token);
    if (!found) return fail("Enlace no encontrado", 404);
    const { link } = found;

    if (link.usedAt) return fail("Este enlace ya fue utilizado", 410);
    if (linkIsExpired(link)) return fail("Este enlace expiró", 410);

    const body = await req.json().catch(() => ({}));
    const providedUrl = String((body as { webhook_url?: unknown }).webhook_url || "").trim();
    const providedToken = String((body as { verify_token?: unknown }).verify_token || "").trim();

    let savedToken = "";
    if (link.webhookVerifyTokenEnc) {
      try {
        savedToken = decrypt(link.webhookVerifyTokenEnc);
      } catch {
        savedToken = "";
      }
    }

    const webhookUrl = providedUrl || link.webhookUrl || "";
    const verifyToken = providedToken || savedToken;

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

    const origin = (process.env.APP_URL || new URL(req.url).origin).replace(/\/$/, "");
    const externalRef = link.pendingExternalRef || makeExternalRef(link.accountId);
    const db = getDb();

    await db
      .update(onboardingLinks)
      .set({ webhookUrl, webhookVerifyTokenEnc: encrypt(verifyToken) })
      .where(eq(onboardingLinks.id, link.id));

    if (link.provider === "openbsp") {
      const service = String((body as { service?: unknown }).service || "whatsapp").trim().toLowerCase() || "whatsapp";
      if (service !== "whatsapp") {
        return fail("Por ahora OpenBSP solo está habilitado para WhatsApp.", 400);
      }
      const { session, url } = await startOpenBspConnect({
        accountId: account.id,
        tenantId: link.tenantId,
        onboardingLinkId: link.id,
        externalRef,
        service,
        name: link.label || found.tenant.name || found.accountName || "Coexis",
        webhookUrl,
        verifyToken,
        expiresAt: link.expiresAt,
      });

      await db
        .update(onboardingLinks)
        .set({ pendingExternalRef: externalRef, pendingSessionId: session.id })
        .where(eq(onboardingLinks.id, link.id));

      return ok({ url, sessionId: session.id, provider: "openbsp" });
    }

    const session = await easy.createSession({
      redirect_url: `${origin}/onboarding/${token}/return`,
      external_ref: externalRef,
      webhook_url: webhookUrl,
      webhook_verify_token: verifyToken,
      channel: "whatsapp",
      partner_name: process.env.PARTNER_NAME || found.accountName || undefined,
    });

    await db
      .update(onboardingLinks)
      .set({ pendingExternalRef: externalRef, pendingSessionId: session.id })
      .where(eq(onboardingLinks.id, link.id));

    return ok({ url: session.url, sessionId: session.id, provider: "easy" });
  } catch (e) {
    return handleError(e);
  }
}
