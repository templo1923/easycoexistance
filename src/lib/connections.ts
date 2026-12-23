import { and, eq } from "drizzle-orm";
import { getDb } from "./db";
import { alerts, connectionEvents, connections, type Connection } from "./db/schema";
import { easy, type EasyConnection } from "./easy";
import { daysSince } from "./format";
import { stripWebhookSecret } from "./webhook";
import { emitAlertLifecycle, sendAlertNotifications } from "./notifications";

export function externalRefPrefix(accountId: string) {
  return `acct_${accountId.slice(0, 8)}_`;
}

export function ownsExternalRef(accountId: string, ref?: string | null) {
  return !!ref && ref.startsWith(externalRefPrefix(accountId));
}

export function makeExternalRef(accountId: string) {
  const suffix = Math.random().toString(36).slice(2, 8);
  return `${externalRefPrefix(accountId)}${suffix}`;
}

export function publicConnection(conn: Connection) {
  const {
    webhookVerifyTokenEnc, webhookSecretEnc, inboundForwardSecretEnc,
    provider, easyConnectionId, openbspAddress, openbspService, ...rest
  } = conn;
  return {
    ...rest,
    canEditWebhook: provider !== "openbsp",
    hasWebhookSecret: !!webhookSecretEnc,
    hasInboundSecret: !!inboundForwardSecretEnc,
  };
}

export function easyToRow(accountId: string, c: EasyConnection, externalRef: string) {
  return {
    accountId,
    provider: "easy",
    connectionType: "coexistence",
    easyConnectionId: c.id,
    externalRef,
    phone: c.phone,
    displayName: c.name,
    wabaId: c.waba_id,
    phoneNumberId: c.phone_number_id,
    status: c.status,
    qualityRating: c.quality_rating,
    messagingTier: c.messaging_tier,
    sendingHealth: c.sending_health,
    sendingBlockCode: c.sending_block_code,
    sendingBlockedSince: c.sending_blocked_since ? new Date(c.sending_blocked_since) : null,
    tokenReady: c.token_ready,
    inboundMode: c.inbound_mode,
    webhookUrl: stripWebhookSecret(c.webhook_url),
    connectedAt: c.created_at ? new Date(c.created_at) : new Date(),
    lastSyncedAt: new Date(),
    updatedAt: new Date(),
  };
}

async function ensureAlert(
  conn: Connection,
  type: string,
  severity: "info" | "warning" | "critical",
  title: string,
  message: string
) {
  const db = getDb();
  const [existing] = await db
    .select({ id: alerts.id })
    .from(alerts)
    .where(and(eq(alerts.connectionId, conn.id), eq(alerts.type, type), eq(alerts.status, "open")))
    .limit(1);
  if (existing) return;
  const [alert] = await db
    .insert(alerts)
    .values({
      accountId: conn.accountId,
      connectionId: conn.id,
      type,
      severity,
      title,
      message,
    })
    .returning();
  if (!alert) return;
  await sendAlertNotifications(alert, conn).catch(() => {});
  await emitAlertLifecycle(alert, conn, "alert.opened").catch(() => {});
}

async function resolveAlert(conn: Connection, type: string) {
  const db = getDb();
  const [alert] = await db
    .update(alerts)
    .set({ status: "resolved", resolvedAt: new Date() })
    .where(and(eq(alerts.connectionId, conn.id), eq(alerts.type, type), eq(alerts.status, "open")))
    .returning();
  if (alert) await emitAlertLifecycle(alert, conn, "alert.resolved").catch(() => {});
}

export async function recomputeAlerts(conn: Connection) {
  const active = new Set<string>();

  if (conn.status && ["disconnected", "banned", "suspended", "removed"].includes(conn.status)) {
    active.add("disconnected");
    await ensureAlert(
      conn,
      "disconnected",
      "critical",
      "Número desconectado",
      "El número perdió la conexión. Reconéctalo desde el panel."
    );
  }
  if (!conn.tokenReady) {
    active.add("token_missing");
    await ensureAlert(
      conn,
      "token_missing",
      "critical",
      "Token no listo",
      "Meta no entregó el token del número. Hay que reconectar."
    );
  }
  if (conn.sendingHealth === "BLOCKED") {
    active.add("sending_blocked");
    await ensureAlert(
      conn,
      "sending_blocked",
      "critical",
      "Meta bloqueó el envío",
      `Meta no está entregando mensajes iniciados por la empresa${conn.sendingBlockCode ? ` (${conn.sendingBlockCode})` : ""}.`
    );
  }
  if (conn.qualityRating === "RED") {
    active.add("quality_red");
    await ensureAlert(conn, "quality_red", "warning", "Calidad en rojo", "No envíes campañas hasta recuperar la calidad.");
  }

  const inactive = daysSince(conn.connectedAt);
  if (conn.status === "connected" && inactive !== null && inactive >= 12) {
    active.add("app_inactive_14d");
    await ensureAlert(
      conn,
      "app_inactive_14d",
      "warning",
      "Riesgo de desconexión por inactividad",
      `La conexión tiene ~${inactive} días. Si la app de WhatsApp Business no se abre antes de 14 días, Meta desconecta el número.`
    );
  }

  const all = ["disconnected", "token_missing", "sending_blocked", "quality_red", "app_inactive_14d"];
  for (const type of all) {
    if (!active.has(type)) await resolveAlert(conn, type);
  }
}

export async function syncConnection(conn: Connection) {
  const db = getDb();

  if (conn.provider === "openbsp") {
    if (!conn.openbspAddress) {
      throw Object.assign(new Error("La conexión OpenBSP no tiene dirección guardada"), { status: 409 });
    }
    const { openbsp } = await import("./openbsp");
    const { processOpenBspAddress } = await import("./openbsp-connect");
    const row = await openbsp.getAddress(conn.openbspAddress, conn.openbspService || "whatsapp");
    if (!row) {
      throw Object.assign(new Error("La cuenta ya no existe en OpenBSP"), { status: 404 });
    }
    const result = await processOpenBspAddress(row, {});
    if (result.ignored) {
      throw Object.assign(new Error("OpenBSP devolvió una cuenta que no corresponde a esta conexión"), {
        status: 409,
      });
    }
    return result.connection;
  }

  const fresh = await easy.getConnection(conn.easyConnectionId!);
  const [updated] = await db
    .update(connections)
    .set({
      phone: fresh.phone,
      displayName: fresh.name,
      wabaId: fresh.waba_id,
      phoneNumberId: fresh.phone_number_id,
      status: fresh.status,
      qualityRating: fresh.quality_rating,
      messagingTier: fresh.messaging_tier,
      sendingHealth: fresh.sending_health,
      sendingBlockCode: fresh.sending_block_code,
      sendingBlockedSince: fresh.sending_blocked_since ? new Date(fresh.sending_blocked_since) : null,
      tokenReady: fresh.token_ready,
      inboundMode: fresh.inbound_mode,
      webhookUrl: stripWebhookSecret(fresh.webhook_url),
      lastSyncedAt: new Date(),
      updatedAt: new Date(),
    })
    .where(eq(connections.id, conn.id))
    .returning();

  await recomputeAlerts(updated);
  return updated;
}

export async function syncTimeline(conn: Connection) {
  if (conn.provider === "openbsp") return [];
  const db = getDb();
  const res = await easy.getConnectionEvents(conn.easyConnectionId!, 50);
  for (const ev of res.data || []) {
    await db
      .insert(connectionEvents)
      .values({
        connectionId: conn.id,
        source: ev.source || "easy",
        type: ev.type,
        summary: ev.summary,
        payload: ev as unknown as Record<string, unknown>,
        externalEventId: `easy:${ev.id}`,
        occurredAt: new Date(ev.created_at),
      })
      .onConflictDoNothing();
  }
  return res.data || [];
}
