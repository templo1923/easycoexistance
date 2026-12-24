import crypto from "node:crypto";
import { stripWebhookSecret } from "./webhook";

export class OpenBspError extends Error {
  status: number;
  detail?: unknown;
  constructor(message: string, status: number, detail?: unknown) {
    super(message);
    this.status = status;
    this.detail = detail;
  }
}

function baseUrl() {
  return (process.env.OPENBSP_BASE_URL || "https://nheelwshzbgenpavwhcy.supabase.co").replace(/\/$/, "");
}

function dashboardUrl() {
  return (process.env.OPENBSP_DASHBOARD_URL || "https://web.openbsp.dev").replace(/\/$/, "");
}

function requireEnv(name: "OPENBSP_PUBLISHABLE_KEY" | "OPENBSP_API_KEY") {
  const value = process.env[name];
  if (!value) throw new OpenBspError(`Falta ${name}`, 500);
  return value;
}

export function openbspOrganizationId() {
  return (process.env.OPENBSP_ORG_ID || "").trim();
}

export function openBspOnboardUrl(tokenId: string, service = "whatsapp") {
  return `${dashboardUrl()}/onboard/${encodeURIComponent(service)}/${encodeURIComponent(tokenId)}`;
}

async function openbspRequest<T>(path: string, init?: RequestInit): Promise<T> {
  const publishable = requireEnv("OPENBSP_PUBLISHABLE_KEY");
  const secret = requireEnv("OPENBSP_API_KEY");
  const res = await fetch(`${baseUrl()}${path}`, {
    ...init,
    cache: "no-store",
    headers: {
      apikey: publishable,
      "api-key": secret,
      "Content-Type": "application/json",
      Accept: "application/json",
      ...(init?.headers || {}),
    },
  });
  const text = await res.text();
  let json: any = {};
  try {
    json = text ? JSON.parse(text) : {};
  } catch {
    json = { raw: text };
  }
  if (!res.ok) {
    throw new OpenBspError(
      json?.message || json?.hint || json?.error || `El servicio respondió ${res.status}`,
      res.status,
      json
    );
  }
  return json as T;
}

export type OpenBspAddressRow = {
  organization_id?: string | null;
  service?: string | null;
  address?: string | null;
  status?: string | null;
  extra?: Record<string, unknown> | null;
  issue?: { reason?: string | null; until?: string | null; detail?: string | null } | null;
  vault?: Record<string, unknown> | null;
  deleted_at?: string | null;
  created_at?: string | null;
  updated_at?: string | null;
};

const ADDRESS_SELECT = "organization_id,service,address,status,extra,issue,deleted_at,created_at,updated_at";

export const openbsp = {
  createOnboardingToken(body: {
    name: string;
    organizationId?: string;
    service?: string;
    expiresAt: Date | string;
    callbackUrl?: string;
    verifyToken?: string;
  }) {
    const organizationId = body.organizationId || openbspOrganizationId();
    if (!organizationId) throw new OpenBspError("Falta OPENBSP_ORG_ID", 500);
    const payload = {
      name: body.name,
      organization_id: organizationId,
      service: body.service || "whatsapp",
      expires_at: typeof body.expiresAt === "string" ? body.expiresAt : body.expiresAt.toISOString(),
      ...(body.callbackUrl ? { callback_url: body.callbackUrl } : {}),
      ...(body.verifyToken ? { verify_token: body.verifyToken } : {}),
    };
    return openbspRequest<{ id: string } | Array<{ id: string }>>("/rest/v1/onboarding_tokens?select=id", {
      method: "POST",
      headers: { Prefer: "return=representation" },
      body: JSON.stringify(payload),
    }).then((json) => {
      const row = Array.isArray(json) ? json[0] : json;
      if (!row?.id) throw new OpenBspError("El servicio no devolvió el token de onboarding", 502);
      return row;
    });
  },

  getAddress(address: string, service = "whatsapp") {
    const org = openbspOrganizationId();
    const orgFilter = org ? `&organization_id=eq.${encodeURIComponent(org)}` : "";
    const path =
      `/rest/v1/organizations_addresses?address=eq.${encodeURIComponent(address)}` +
      `&service=eq.${encodeURIComponent(service)}${orgFilter}` +
      `&select=${ADDRESS_SELECT}&limit=1`;
    return openbspRequest<OpenBspAddressRow[]>(path).then((rows) => rows[0] || null);
  },

  findAddressByOnboardingToken(tokenId: string, service = "whatsapp") {
    const org = openbspOrganizationId();
    const orgFilter = org ? `&organization_id=eq.${encodeURIComponent(org)}` : "";
    const path =
      `/rest/v1/organizations_addresses?service=eq.${encodeURIComponent(service)}` +
      `&extra->>onboarding_token_id=eq.${encodeURIComponent(tokenId)}${orgFilter}` +
      `&select=${ADDRESS_SELECT}&limit=1`;
    return openbspRequest<OpenBspAddressRow[]>(path).then((rows) => rows[0] || null);
  },

  getAddressToken(address: string, service = "whatsapp") {
    const org = openbspOrganizationId();
    const orgFilter = org ? `&organization_id=eq.${encodeURIComponent(org)}` : "";
    const path =
      `/rest/v1/organizations_addresses?address=eq.${encodeURIComponent(address)}` +
      `&service=eq.${encodeURIComponent(service)}${orgFilter}` +
      `&select=token:decrypted_vault->>access_token&limit=1`;
    return openbspRequest<Array<{ token?: string | null }>>(path).then((rows) => {
      const token = rows[0]?.token;
      return typeof token === "string" && token.trim() ? token : null;
    });
  },
};

function textValue(value: unknown) {
  return typeof value === "string" && value.trim() ? value.trim() : null;
}

function metricValue(value: unknown) {
  if (typeof value === "string") return value.trim() || null;
  if (value && typeof value === "object") {
    const inner = (value as Record<string, unknown>).value;
    return typeof inner === "string" && inner.trim() ? inner.trim() : null;
  }
  return null;
}

export function openBspIssueReason(issue: unknown) {
  if (!issue || typeof issue !== "object") return null;
  return textValue((issue as Record<string, unknown>).reason);
}

const STATUS_BY_REASON: Record<string, string> = {
  logged_out: "disconnected",
  expired: "disconnected",
  outdated: "disconnected",
  banned: "banned",
  violation: "suspended",
  removed: "removed",
  offboarded: "removed",
  moved: "removed",
  replaced: "removed",
  deleted: "removed",
  restricted: "degraded",
  locked: "degraded",
  payment: "degraded",
};

const TOKEN_DEAD_REASONS = new Set([
  "logged_out",
  "expired",
  "outdated",
  "banned",
  "removed",
  "offboarded",
  "moved",
  "replaced",
  "deleted",
]);

export function openBspToFields(data: OpenBspAddressRow) {
  const extra =
    data.extra && typeof data.extra === "object" ? (data.extra as Record<string, unknown>) : {};
  const rawStatus = textValue(data.status) || "disconnected";
  const reason = openBspIssueReason(data.issue);
  const deleted = Boolean(data.deleted_at);
  const status = deleted ? "disconnected" : (reason && STATUS_BY_REASON[reason]) || rawStatus;
  const tokenReady = !deleted && rawStatus === "connected" && !(reason && TOKEN_DEAD_REASONS.has(reason));
  const address = textValue(data.address);
  const callbackUrl = textValue(extra.callback_url);
  // OpenBSP usa existing_phone_number para coexistencia y new_phone_number/only_waba para dedicado.
  const connectionType =
    textValue(extra.flow_type) === "existing_phone_number" ? "coexistence" : "dedicated";

  return {
    provider: "openbsp",
    connectionType,
    openbspAddress: address,
    openbspService: textValue(data.service) || "whatsapp",
    phoneNumberId: address,
    phone: textValue(extra.phone_number) ?? textValue(extra.display_phone_number),
    displayName:
      textValue(extra.verified_name) ?? textValue(extra.name) ?? textValue(extra.username),
    wabaId: textValue(extra.waba_id),
    status,
    qualityRating: metricValue(extra.quality_rating)?.toUpperCase() ?? null,
    messagingTier: metricValue(extra.messaging_limit) ?? null,
    sendingHealth: null as string | null,
    tokenReady,
    webhookUrl: callbackUrl ? stripWebhookSecret(callbackUrl) : null,
  };
}

export function sanitizeOpenBspPayload<T>(value: T): T {
  const SECRET_KEYS = new Set(["access_token", "refresh_token", "verify_token"]);
  if (Array.isArray(value)) return value.map((item) => sanitizeOpenBspPayload(item)) as T;
  if (value && typeof value === "object") {
    const out: Record<string, unknown> = {};
    for (const [key, inner] of Object.entries(value as Record<string, unknown>)) {
      if (SECRET_KEYS.has(key.toLowerCase())) continue;
      out[key] = sanitizeOpenBspPayload(inner);
    }
    return out as T;
  }
  return value;
}

function secretCandidateKeys(secret: string) {
  const trimmed = secret.trim();
  const withoutPrefix = trimmed.replace(/^whsec_/, "");
  const keys: Buffer[] = [Buffer.from(trimmed, "utf8"), Buffer.from(withoutPrefix, "utf8")];
  if (/^[A-Za-z0-9+/]+={0,2}$/.test(withoutPrefix)) {
    const decoded = Buffer.from(withoutPrefix, "base64");
    if (decoded.length) keys.push(decoded);
  }
  return keys;
}

export function verifyOpenBspSignature(
  raw: string,
  headers: { id: string | null; timestamp: string | null; signature: string | null },
  secret: string | undefined
) {
  if (!secret || !headers.id || !headers.timestamp || !headers.signature) return false;
  const timestamp = Number(headers.timestamp);
  if (!Number.isFinite(timestamp)) return false;
  if (Math.abs(Date.now() / 1000 - timestamp) > 300) return false;
  const message = `${headers.id}.${headers.timestamp}.${raw}`;
  const supplied = headers.signature
    .split(/\s+/)
    .map((part) => part.trim())
    .filter(Boolean)
    .map((part) => {
      const index = part.indexOf(",");
      if (index === -1) return null;
      const version = part.slice(0, index);
      const value = part.slice(index + 1);
      return version === "v1" && value ? value : null;
    })
    .filter((value): value is string => Boolean(value));

  if (!supplied.length) return false;
  for (const key of secretCandidateKeys(secret)) {
    const expected = crypto.createHmac("sha256", key).update(message).digest("base64");
    const expectedBuffer = Buffer.from(expected);
    for (const signature of supplied) {
      const candidate = Buffer.from(signature);
      if (
        candidate.length === expectedBuffer.length &&
        crypto.timingSafeEqual(candidate, expectedBuffer)
      ) {
        return true;
      }
    }
  }
  return false;
}
