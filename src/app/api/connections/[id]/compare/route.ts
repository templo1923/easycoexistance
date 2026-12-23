import { requireConnection } from "@/lib/auth";
import { handleError, ok } from "@/lib/api";
import { easy } from "@/lib/easy";
import { getCredentials } from "@/lib/creds";
import { getHealth, metaGet } from "@/lib/meta";
import { buildComparison } from "@/lib/compare";
import { openBspToFields, openbsp } from "@/lib/openbsp";
import { stripWebhookSecret } from "@/lib/webhook";

export const runtime = "nodejs";

export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params;
    const { conn } = await requireConnection(id);
    const errors: Record<string, string> = {};
    const isOpenBsp = conn.provider === "openbsp";

    let easyPublic: Record<string, unknown> | null = null;
    let accessToken: string | null = null;
    let graphApiBase = "https://graph.facebook.com/v21.0";

    if (isOpenBsp) {
      if (conn.openbspAddress) {
        try {
          const row = await openbsp.getAddress(conn.openbspAddress, conn.openbspService || "whatsapp");
          if (row) {
            const fields = openBspToFields(row);
            easyPublic = {
              id: conn.openbspAddress,
              external_ref: conn.externalRef,
              phone: fields.phone,
              name: fields.displayName,
              waba_id: fields.wabaId,
              phone_number_id: fields.phoneNumberId,
              status: fields.status,
              quality_rating: fields.qualityRating,
              messaging_tier: fields.messagingTier,
              sending_health: fields.sendingHealth,
              sending_block_code: null,
              sending_blocked_since: null,
              token_ready: fields.tokenReady,
              inbound_mode: null,
              webhook_url: fields.webhookUrl,
              created_at: conn.connectedAt?.toISOString() ?? null,
            };
          }
        } catch (e) {
          errors.openbsp = (e as Error).message;
        }
      }
      if (!easyPublic) {
        easyPublic = {
          id: conn.openbspAddress,
          external_ref: conn.externalRef,
          phone: conn.phone,
          name: conn.displayName,
          waba_id: conn.wabaId,
          phone_number_id: conn.phoneNumberId,
          status: conn.status,
          quality_rating: conn.qualityRating,
          messaging_tier: conn.messagingTier,
          sending_health: conn.sendingHealth,
          sending_block_code: conn.sendingBlockCode,
          sending_blocked_since: null,
          token_ready: conn.tokenReady,
          inbound_mode: null,
          webhook_url: conn.webhookUrl,
          created_at: conn.connectedAt?.toISOString() ?? null,
        };
      }
      if (conn.tokenReady) {
        try {
          const cred = await getCredentials(conn);
          accessToken = cred.access_token;
          graphApiBase = cred.graph_api_base;
        } catch (e) {
          errors.openbsp_token = (e as Error).message;
        }
      }
    } else {
      let easyFull: Awaited<ReturnType<typeof easy.getConnection>> | null = null;
      try {
        easyFull = await easy.getConnection(conn.easyConnectionId!, conn.tokenReady);
      } catch (e) {
        errors.easy = (e as Error).message;
      }

      easyPublic = easyFull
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
      accessToken = easyFull?.credentials?.access_token ?? null;
      if (easyFull?.credentials?.graph_api_base) graphApiBase = easyFull.credentials.graph_api_base;
    }

    let meta: Record<string, any> | null = null;
    let metaAvailable = false;

    if (conn.tokenReady && accessToken && conn.wabaId && conn.phoneNumberId) {
      const [health, apps] = await Promise.allSettled([
        getHealth(graphApiBase, accessToken, conn.phoneNumberId, conn.wabaId),
        metaGet<{ data?: any[] }>(graphApiBase, accessToken, `/${conn.wabaId}/subscribed_apps`),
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
          : isOpenBsp
            ? "OpenBSP no entregó access_token para consultar Meta"
            : "Easy no entregó access_token para consultar Meta";
    }

    return ok({
      fetchedAt: new Date().toISOString(),
      provider: conn.provider || "easy",
      easy: easyPublic,
      meta,
      metaAvailable,
      comparison: buildComparison(easyPublic, meta, metaAvailable, isOpenBsp ? "openbsp" : "easy"),
      errors,
    });
  } catch (e) {
    return handleError(e);
  }
}
