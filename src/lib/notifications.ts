import crypto from "node:crypto";
import { desc, eq } from "drizzle-orm";
import { getDb } from "./db";
import {
  alertDestinations,
  lifecycleDeliveries,
  tenants,
  type Alert,
  type Connection,
} from "./db/schema";
import { decrypt, encrypt } from "./crypto";
import { getAccountSettings, isSafeHttpsUrl, updateAccountSettings } from "./settings";

export const LIFECYCLE_SECRET_PREFIX = "cx_whsec_";

export function generateLifecycleSecret() {
  return `${LIFECYCLE_SECRET_PREFIX}${crypto.randomBytes(24).toString("base64url")}`;
}

export function publicAlertDestination(row: {
  id: string;
  type: string;
  label: string | null;
  urlEnc: string;
  active: boolean;
  createdAt: Date;
}) {
  let host = "webhook";
  try {
    host = new URL(decrypt(row.urlEnc)).host;
  } catch {}
  return {
    id: row.id,
    type: row.type,
    label: row.label,
    active: row.active,
    createdAt: row.createdAt,
    host,
  };
}

function alertPayload(alert: Alert, conn?: Connection | null, event = "alert.opened") {
  return {
    event,
    alert: {
      id: alert.id,
      type: alert.type,
      severity: alert.severity,
      title: alert.title,
      message: alert.message,
      status: alert.status,
      createdAt: alert.createdAt,
    },
    connection: conn
      ? {
          id: conn.id,
          displayName: conn.displayName,
          phone: conn.phone,
          status: conn.status,
          qualityRating: conn.qualityRating,
          sendingHealth: conn.sendingHealth,
        }
      : null,
  };
}

function slackText(alert: Alert, conn?: Connection | null) {
  const who = conn?.displayName || conn?.phone || "Conexión";
  const link = conn && process.env.APP_URL ? `${process.env.APP_URL.replace(/\/$/, "")}/app/conexiones/${conn.id}` : "";
  return `*[${alert.severity.toUpperCase()}] ${alert.title}*\n${who}\n${alert.message}${link ? `\n${link}` : ""}`;
}

async function postJson(url: string, body: unknown, timeoutMs = 8000) {
  const res = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(timeoutMs),
    cache: "no-store",
  });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res;
}

export async function sendAlertNotifications(alert: Alert, conn?: Connection | null) {
  try {
    const rows = await getDb()
      .select()
      .from(alertDestinations)
      .where(eq(alertDestinations.accountId, alert.accountId));
    const active = rows.filter((r) => r.active);
    if (!active.length) return;

    await Promise.allSettled(
      active.map(async (dest) => {
        try {
          const url = decrypt(dest.urlEnc);
          if (!isSafeHttpsUrl(url)) return;
          const body =
            dest.type === "slack"
              ? { text: slackText(alert, conn) }
              : alertPayload(alert, conn);
          await postJson(url, body);
        } catch {}
      })
    );
  } catch {}
}

export async function sendTestDestinationById(accountId: string, id: string) {
  const [dest] = await getDb()
    .select()
    .from(alertDestinations)
    .where(eq(alertDestinations.id, id))
    .limit(1);
  if (!dest || dest.accountId !== accountId) throw new Error("NOT_FOUND");
  const url = decrypt(dest.urlEnc);
  if (!isSafeHttpsUrl(url)) throw new Error("URL inválida");
  const body =
    dest.type === "slack"
      ? { text: "*Coexis* — prueba de alertas. Si ves esto, el destino funciona." }
      : { event: "ping", message: "Prueba de alertas de Coexis" };
  await postJson(url, body);
  return { sent: true };
}

export async function saveLifecycleWebhook(accountId: string, url: string | null) {
  const current = await getAccountSettings(accountId);
  if (url && !isSafeHttpsUrl(url)) throw new Error("URL inválida");
  const secret = current.lifecycleSecretEnc ? null : generateLifecycleSecret();
  const row = await updateAccountSettings(accountId, {
    lifecycleUrl: url,
    ...(secret ? { lifecycleSecretEnc: encrypt(secret) } : {}),
  });
  return { settings: row, secret };
}

export async function rotateLifecycleSecret(accountId: string) {
  const secret = generateLifecycleSecret();
  await getAccountSettings(accountId);
  const row = await updateAccountSettings(accountId, { lifecycleSecretEnc: encrypt(secret) });
  return { settings: row, secret };
}

export async function emitLifecycleEvent(accountId: string, event: string, data: unknown) {
  const row = await getAccountSettings(accountId);
  if (!row.lifecycleUrl || !row.lifecycleSecretEnc) return;
  if (!isSafeHttpsUrl(row.lifecycleUrl)) return;

  const secret = decrypt(row.lifecycleSecretEnc);
  const id = crypto.randomUUID();
  const timestamp = Math.floor(Date.now() / 1000);
  const body = { id, event, createdAt: new Date().toISOString(), data };
  const raw = JSON.stringify(body);
  const signature = crypto.createHmac("sha256", secret).update(`${timestamp}.${raw}`).digest("hex");

  const db = getDb();
  const [delivery] = await db
    .insert(lifecycleDeliveries)
    .values({ accountId, event, url: row.lifecycleUrl, payload: body, status: "pending" })
    .returning();

  try {
    const res = await fetch(row.lifecycleUrl, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-Coexis-Event": event,
        "X-Coexis-Timestamp": String(timestamp),
        "X-Coexis-Signature-256": `sha256=${signature}`,
      },
      body: raw,
      signal: AbortSignal.timeout(8000),
      cache: "no-store",
    });
    await db
      .update(lifecycleDeliveries)
      .set({
        status: res.ok ? "success" : "failed",
        responseStatus: res.status,
        deliveredAt: new Date(),
        error: res.ok ? null : `HTTP ${res.status}`,
      })
      .where(eq(lifecycleDeliveries.id, delivery.id));
  } catch (e) {
    await db
      .update(lifecycleDeliveries)
      .set({ status: "failed", error: (e as Error).message, deliveredAt: new Date() })
      .where(eq(lifecycleDeliveries.id, delivery.id));
  }
}

export function lifecycleConnection(conn: Connection) {
  return {
    id: conn.id,
    displayName: conn.displayName,
    phone: conn.phone,
    wabaId: conn.wabaId,
    phoneNumberId: conn.phoneNumberId,
    status: conn.status,
    qualityRating: conn.qualityRating,
    messagingTier: conn.messagingTier,
    sendingHealth: conn.sendingHealth,
    tokenReady: conn.tokenReady,
    tenantId: conn.tenantId,
    connectedAt: conn.connectedAt,
  };
}

export async function emitConnectionLifecycle(
  conn: Connection,
  event: string,
  extra?: Record<string, unknown>
) {
  const targets = new Set<string>([conn.accountId]);
  if (conn.tenantId) {
    const [tenant] = await getDb()
      .select({ accountId: tenants.accountId })
      .from(tenants)
      .where(eq(tenants.id, conn.tenantId))
      .limit(1);
    if (tenant?.accountId) targets.add(tenant.accountId);
  }

  const data = { connection: lifecycleConnection(conn), ...(extra || {}) };
  await Promise.allSettled([...targets].map((accountId) => emitLifecycleEvent(accountId, event, data)));
}

export async function emitAlertLifecycle(
  alert: Alert,
  conn?: Connection | null,
  event = "alert.opened"
) {
  const base = alertPayload(alert, conn, event);
  const targets = new Set<string>([alert.accountId]);
  if (conn?.tenantId) {
    const [tenant] = await getDb()
      .select({ accountId: tenants.accountId })
      .from(tenants)
      .where(eq(tenants.id, conn.tenantId))
      .limit(1);
    if (tenant?.accountId) targets.add(tenant.accountId);
  }
  await Promise.allSettled(
    [...targets].map((accountId) => emitLifecycleEvent(accountId, event, base))
  );
}

export async function emitTestLifecycle(accountId: string) {
  const row = await getAccountSettings(accountId);
  if (!row.lifecycleUrl) throw new Error("Configura el webhook primero");
  await emitLifecycleEvent(accountId, "ping", {
    message: "Prueba de webhook de ciclo de vida de Coexis",
  });
  return { sent: true };
}

export async function recentDeliveries(accountId: string) {
  return getDb()
    .select()
    .from(lifecycleDeliveries)
    .where(eq(lifecycleDeliveries.accountId, accountId))
    .orderBy(desc(lifecycleDeliveries.createdAt))
    .limit(20);
}


