import type { Connection, Tenant } from "./db/schema";

export function serializeConnection(conn: Connection) {
  return {
    id: conn.id,
    externalRef: conn.externalRef,
    tenantId: conn.tenantId,
    provider: conn.provider || "easy",
    connectionType: conn.connectionType,
    openbspAddress: conn.openbspAddress,
    openbspService: conn.openbspService,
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
