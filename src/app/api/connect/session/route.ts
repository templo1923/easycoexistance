import { requireAccount } from "@/lib/auth";
import { fail, handleError, ok } from "@/lib/api";
import { easy } from "@/lib/easy";
import { makeExternalRef } from "@/lib/connections";

export const runtime = "nodejs";

export async function POST(req: Request) {
  try {
    const account = await requireAccount();
    const body = await req.json().catch(() => ({}));
    const webhookUrl: string | undefined = body.webhook_url?.trim() || undefined;
    const verifyToken: string | undefined = body.webhook_verify_token?.trim() || undefined;

    if (webhookUrl && !webhookUrl.startsWith("https://")) return fail("webhook_url debe ser https://");
    if (webhookUrl && webhookUrl.length > 200) return fail("webhook_url supera 200 caracteres");
    if (webhookUrl && (!verifyToken || verifyToken.length < 8)) return fail("Falta webhook_verify_token (mínimo 8)");

    const origin = process.env.APP_URL || new URL(req.url).origin;
    const externalRef = makeExternalRef(account.id);

    const session = await easy.createSession({
      redirect_url: `${origin}/app/connect/return`,
      external_ref: externalRef,
      webhook_url: webhookUrl,
      webhook_verify_token: verifyToken,
      channel: "whatsapp",
    });

    return ok({ url: session.url, sessionId: session.id, externalRef });
  } catch (e) {
    return handleError(e);
  }
}
