import { eq } from "drizzle-orm";
import { requireConnection } from "@/lib/auth";
import { fail, handleError, ok } from "@/lib/api";
import { getDb } from "@/lib/db";
import { connections } from "@/lib/db/schema";
import { easy } from "@/lib/easy";
import { encrypt, decrypt } from "@/lib/crypto";
import {
  generateWebhookSecret,
  isValidWebhookUrl,
  MAX_WEBHOOK_URL_LENGTH,
  MIN_VERIFY_TOKEN_LENGTH,
  stripWebhookSecret,
  withWebhookSecret,
} from "@/lib/webhook";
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
    const { conn } = await requireConnection(id, { allowTenant: false });
    if (conn.provider === "openbsp") {
      return fail(
        "El webhook de OpenBSP se configuró al conectar con el token de onboarding. Para cambiarlo, reconecta la conexión.",
        409
      );
    }
    const body = await req.json().catch(() => ({}));

    if (body.clear === true) {
      await easy.setWebhook(conn.easyConnectionId!, null);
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
    if (!isValidWebhookUrl(url)) return fail("La URL debe ser HTTPS, pública y válida");
    if (url.length > MAX_WEBHOOK_URL_LENGTH) {
      return fail(`La URL del webhook no puede superar ${MAX_WEBHOOK_URL_LENGTH} caracteres`);
    }

    if (!verifyToken && conn.webhookVerifyTokenEnc) {
      verifyToken = decrypt(conn.webhookVerifyTokenEnc);
    }
    if (!verifyToken || verifyToken.length < MIN_VERIFY_TOKEN_LENGTH) {
      return fail(`Falta verify_token (mínimo ${MIN_VERIFY_TOKEN_LENGTH})`);
    }

    let secret = conn.webhookSecretEnc ? decrypt(conn.webhookSecretEnc) : null;
    let shownSecret: string | undefined;
    if (body.secret === "remove") {
      secret = null;
    } else if (body.secret === "rotate" || (body.secret === "add" && !secret)) {
      secret = generateWebhookSecret();
      shownSecret = secret;
    }

    const fullUrl = withWebhookSecret(url, secret);
    if (fullUrl.length > MAX_WEBHOOK_URL_LENGTH) {
      return fail(`La URL con secreto supera ${MAX_WEBHOOK_URL_LENGTH} caracteres`);
    }

    const result = await easy.setWebhook(conn.easyConnectionId!, fullUrl, verifyToken);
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
