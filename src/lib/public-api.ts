import type { Connection, Tenant } from "./db/schema";

export function serializeConnection(conn: Connection) {
  return {
    id: conn.id,
    externalRef: conn.externalRef,
    tenantId: conn.tenantId,
    connectionType: conn.connectionType,
    phone: conn.phone,
    displayName: conn.displayName,
    wabaId: conn.wabaId,
    phoneNumberId: conn.phoneNumberId,
    status: conn.status,
    qualityRating: conn.qualityRating,
    messagingTier: conn.messagingTier,
    sendingHealth: conn.sendingHealth,
    sendingBlockCode: conn.sendingBlockCode,
    tokenReady: conn.tokenReady,
    inboundMode: conn.inboundMode,
    webhookUrl: conn.webhookUrl,
    connectedAt: conn.connectedAt,
    lastSyncedAt: conn.lastSyncedAt,
    createdAt: conn.createdAt,
    updatedAt: conn.updatedAt,
  };
}

export function serializeTenant(tenant: Tenant) {
  return {
    id: tenant.id,
    name: tenant.name,
    externalRef: tenant.externalRef,
    createdAt: tenant.createdAt,
  };
}

const PROVIDER_MENTIONS =
  /\b(?:[\w-]+\.)*(?:openbsp\.dev|easycoexistence\.com)\b|\b(?:OpenBSP|EasyCoexistence)\b/gi;

export function serializeConnectionEvent<T extends { type: string; summary: string | null }>(event: T) {
  const type = event.type
    .replace(/^openbsp\.account\./, "connection.account.")
    .replace(/^openbsp\./, "connection.")
    .replace(/^easy\./, "connection.")
    .replace(PROVIDER_MENTIONS, "WhatsApp");
  const summary = event.summary?.replace(PROVIDER_MENTIONS, "WhatsApp");
  return { ...event, type, summary: summary ?? null };
}
