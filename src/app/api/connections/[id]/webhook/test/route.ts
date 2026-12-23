import { requireConnection } from "@/lib/auth";
import { fail, handleError, ok } from "@/lib/api";
import { getDb } from "@/lib/db";
import { webhookProbes } from "@/lib/db/schema";
import { decrypt } from "@/lib/crypto";
import { withWebhookSecret } from "@/lib/webhook";

export const runtime = "nodejs";

export async function POST(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params;
    const { conn } = await requireConnection(id, { allowTenant: false });
    if (!conn.webhookUrl) return fail("Esta conexión no tiene webhook_url", 409);

    const secret = conn.webhookSecretEnc ? decrypt(conn.webhookSecretEnc) : null;
    const target = withWebhookSecret(conn.webhookUrl, secret);
    const started = Date.now();
    let okFlag = false;
    let statusCode: number | null = null;
    let error: string | null = null;
    try {
      const res = await fetch(target, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ test: true, object: "whatsapp_business_account", source: "coexis-panel" }),
      });
      statusCode = res.status;
      okFlag = res.status >= 200 && res.status < 500;
    } catch (e) {
      error = (e as Error).message;
    }
    const latency = Date.now() - started;

    await getDb().insert(webhookProbes).values({
      connectionId: conn.id,
      url: conn.webhookUrl,
      ok: okFlag,
      statusCode,
      latencyMs: latency,
      error,
    });

    return ok({ ok: okFlag, statusCode, latencyMs: latency, error, note: "Un 200/400/405 indica que el endpoint responde." });
  } catch (e) {
    return handleError(e);
  }
}
