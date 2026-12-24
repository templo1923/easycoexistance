import { requireConnection } from "@/lib/auth";
import { fail, handleError, ok } from "@/lib/api";
import { getCredentials } from "@/lib/creds";
import { getHealth } from "@/lib/meta";

export const runtime = "nodejs";

export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params;
    const { conn } = await requireConnection(id);
    if (!conn.tokenReady) return fail("Reconecta el número para consultar su diagnóstico.", 409);
    if (!conn.wabaId || !conn.phoneNumberId) return fail("Faltan los identificadores de WhatsApp de la conexión.", 409);

    const cred = await getCredentials(conn);

    const health = await getHealth(cred.graph_api_base, cred.access_token, conn.phoneNumberId, conn.wabaId, {
      expectedWebhookUrl: conn.webhookUrl,
      connectionType: conn.connectionType,
    });
    return ok({ health, graphApiBase: cred.graph_api_base, fetchedAt: new Date().toISOString() });
  } catch (e) {
    return handleError(e);
  }
}
