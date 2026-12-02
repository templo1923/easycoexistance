import { eq } from "drizzle-orm";
import { requireConnection } from "@/lib/auth";
import { fail, handleError, ok } from "@/lib/api";
import { getDb } from "@/lib/db";
import { connections } from "@/lib/db/schema";
import { easy } from "@/lib/easy";
import { encrypt, decrypt } from "@/lib/crypto";
import { generateWebhookSecret, stripWebhookSecret, withWebhookSecret } from "@/lib/webhook";
import { publicConnection } from "@/lib/connections";

export const runtime = "nodejs";

export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params;
    const { conn } = await requireConnection(id);
    return ok({
      url: conn.webhookUrl,
      hasSecret: !!conn.webhookSecretEnc,
      inboundMode: conn.inboundMode,
    });
  } catch (e) {
    return handleError(e);
  }
}

export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params;
    const { conn } = await requireConnection(id);
    const body = await req.json().catch(() => ({}));

    if (body.clear === true) {
      await easy.setWebhook(conn.easyConnectionId, null);
      const [saved] = await getDb()
        .update(connections)
        .set({ webhookUrl: null, webhookSecretEnc: null, updatedAt: new Date() })
        .where(eq(connections.id, conn.id))
        .returning();
      return ok({ connection: publicConnection(saved), cleared: true });
    }

    const url: string = (body.url || "").trim();
    let verifyToken: string = (body.verify_token || "").trim();
    if (!url) return fail("Falta la URL del webhook");
    if (!url.startsWith("https://")) return fail("La URL debe ser https://");

    if (!verifyToken && conn.webhookVerifyTokenEnc) {
      verifyToken = decrypt(conn.webhookVerifyTokenEnc);
    }
    if (!verifyToken || verifyToken.length < 8) return fail("Falta verify_token (mínimo 8)");

    let secret = conn.webhookSecretEnc ? decrypt(conn.webhookSecretEnc) : null;
    let shownSecret: string | undefined;
    if (body.secret === "remove") {
      secret = null;
    } else if (body.secret === "rotate" || (body.secret === "add" && !secret)) {
      secret = generateWebhookSecret();
      shownSecret = secret;
    }

    const fullUrl = withWebhookSecret(url, secret);
    if (fullUrl.length > 200) return fail("La URL con secreto supera 200 caracteres");

    const result = await easy.setWebhook(conn.easyConnectionId, fullUrl, verifyToken);
    const cleanUrl = stripWebhookSecret(result.webhook_url || fullUrl);

    const [saved] = await getDb()
      .update(connections)
      .set({
        webhookUrl: cleanUrl,
        webhookVerifyTokenEnc: encrypt(verifyToken),
        webhookSecretEnc: secret ? encrypt(secret) : null,
        updatedAt: new Date(),
      })
      .where(eq(connections.id, conn.id))
      .returning();

    return ok({
      connection: publicConnection(saved),
      note: result.note,
      secret: shownSecret,
      hasSecret: !!secret,
    });
  } catch (e) {
    return handleError(e);
  }
}
