import { requireConnection } from "@/lib/auth";
import { handleError, ok } from "@/lib/api";
import { easy } from "@/lib/easy";
import { getHealth, metaGet } from "@/lib/meta";
import { buildComparison } from "@/lib/compare";
import { stripWebhookSecret } from "@/lib/webhook";

export const runtime = "nodejs";

export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params;
    const { conn } = await requireConnection(id);
    const errors: Record<string, string> = {};

    let easyFull: Awaited<ReturnType<typeof easy.getConnection>> | null = null;
    try {
      easyFull = await easy.getConnection(conn.easyConnectionId, conn.tokenReady);
    } catch (e) {
      errors.easy = (e as Error).message;
    }

    const easyPublic = easyFull
      ? {
          id: easyFull.id,
          external_ref: easyFull.external_ref,
          phone: easyFull.phone,
          name: easyFull.name,
          waba_id: easyFull.waba_id,
          phone_number_id: easyFull.phone_number_id,
          status: easyFull.status,
          quality_rating: easyFull.quality_rating,
          messaging_tier: easyFull.messaging_tier,
          sending_health: easyFull.sending_health,
          sending_block_code: easyFull.sending_block_code,
          sending_blocked_since: easyFull.sending_blocked_since,
          token_ready: easyFull.token_ready,
          inbound_mode: easyFull.inbound_mode,
          webhook_url: stripWebhookSecret(easyFull.webhook_url),
          created_at: easyFull.created_at,
        }
      : null;

    const credentials = easyFull?.credentials;
    let meta: Record<string, any> | null = null;
    let metaAvailable = false;

    if (conn.tokenReady && credentials?.access_token && conn.wabaId && conn.phoneNumberId) {
      const [health, apps] = await Promise.allSettled([
        getHealth(
          credentials.graph_api_base,
          credentials.access_token,
          conn.phoneNumberId,
          conn.wabaId
        ),
        metaGet<{ data?: any[] }>(
          credentials.graph_api_base,
          credentials.access_token,
          `/${conn.wabaId}/subscribed_apps`
        ),
      ]);

      if (health.status === "fulfilled") {
        meta = { ...health.value };
        metaAvailable = true;
        for (const key of ["phone", "waba", "profile", "blocked"] as const) {
          const value = (health.value as any)?.[key];
          if (value?.error) errors[`meta_${key}`] = String(value.error);
        }
      } else {
        errors.meta = String(health.reason?.message || health.reason);
      }

      if (apps.status === "fulfilled") {
        meta = { ...(meta || {}), subscribed_apps: apps.value };
      } else {
        errors.meta_apps = String(apps.reason?.message || apps.reason);
      }
    } else {
      errors.meta = !conn.tokenReady
        ? "token_ready es false: reconecta el número para consultar Meta"
        : !conn.wabaId || !conn.phoneNumberId
          ? "Faltan waba_id o phone_number_id para consultar Meta"
          : "Easy no entregó access_token para consultar Meta";
    }

    return ok({
      fetchedAt: new Date().toISOString(),
      easy: easyPublic,
      meta,
      metaAvailable,
      comparison: buildComparison(easyPublic, meta, metaAvailable),
      errors,
    });
  } catch (e) {
    return handleError(e);
  }
}
