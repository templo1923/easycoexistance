import { eq } from "drizzle-orm";
import { requireAccount } from "@/lib/auth";
import { fail, handleError, ok } from "@/lib/api";
import { getDb } from "@/lib/db";
import { onboardingLinks } from "@/lib/db/schema";
import { easy } from "@/lib/easy";
import { makeExternalRef } from "@/lib/connections";
import { decrypt } from "@/lib/crypto";
import { findOnboardingLink, linkIsExpired } from "@/lib/developer";

export const runtime = "nodejs";

export async function POST(req: Request, { params }: { params: Promise<{ token: string }> }) {
  try {
    await requireAccount();
    const { token } = await params;
    const found = await findOnboardingLink(token);
    if (!found) return fail("Enlace no encontrado", 404);
    const { link } = found;

    if (link.usedAt) return fail("Este enlace ya fue utilizado", 410);
    if (linkIsExpired(link)) return fail("Este enlace expiró", 410);

    const verifyToken = link.webhookVerifyTokenEnc ? decrypt(link.webhookVerifyTokenEnc) : undefined;
    const origin = (process.env.APP_URL || new URL(req.url).origin).replace(/\/$/, "");
    const externalRef = link.pendingExternalRef || makeExternalRef(link.accountId);

    const session = await easy.createSession({
      redirect_url: `${origin}/onboarding/${token}/return`,
      external_ref: externalRef,
      webhook_url: link.webhookUrl || undefined,
      webhook_verify_token: verifyToken,
      channel: "whatsapp",
      partner_name: found.accountName || undefined,
    });

    await getDb()
      .update(onboardingLinks)
      .set({ pendingExternalRef: externalRef, pendingSessionId: session.id })
      .where(eq(onboardingLinks.id, link.id));

    return ok({ url: session.url, sessionId: session.id });
  } catch (e) {
    return handleError(e);
  }
}
