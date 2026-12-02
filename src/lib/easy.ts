const BASE = () => process.env.EASY_BASE_URL || "https://easycoexistence.com/api/v1";

export class EasyError extends Error {
  status: number;
  code?: string;
  detail?: unknown;
  constructor(message: string, status: number, code?: string, detail?: unknown) {
    super(message);
    this.status = status;
    this.code = code;
    this.detail = detail;
  }
}

async function easyFetch<T>(path: string, init?: RequestInit): Promise<T> {
  const key = process.env.EASYCOEXISTENCE_API_KEY;
  if (!key) throw new EasyError("Falta EASYCOEXISTENCE_API_KEY", 500);
  const res = await fetch(`${BASE()}${path}`, {
    ...init,
    cache: "no-store",
    headers: {
      Authorization: `Bearer ${key}`,
      "Content-Type": "application/json",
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
    throw new EasyError(
      json?.error?.message || json?.message || `Easy respondió ${res.status}`,
      res.status,
      json?.error?.code,
      json
    );
  }
  return json as T;
}

export type EasyConnection = {
  id: string;
  external_ref: string | null;
  phone: string | null;
  name: string | null;
  waba_id: string | null;
  phone_number_id: string | null;
  status: string;
  quality_rating: string | null;
  messaging_tier: string | null;
  sending_health: string | null;
  sending_block_code: string | null;
  sending_blocked_since: string | null;
  token_ready: boolean;
  inbound_mode: string;
  webhook_url: string | null;
  created_at: string;
  credentials?: {
    graph_api_base: string;
    send_endpoint: string;
    access_token: string;
  };
};

export type EasySession = {
  id: string;
  url: string;
  channel: string;
  status: string;
  external_ref: string | null;
  connection_id: string | null;
  channel_id: string | null;
  token_ready: boolean;
  redirect_url: string;
  webhook_url: string | null;
  last_error: string | null;
  expires_at: string;
};

export const easy = {
  createSession(body: {
    redirect_url: string;
    external_ref?: string;
    partner_name?: string;
    webhook_url?: string;
    webhook_verify_token?: string;
    channel?: string;
  }) {
    return easyFetch<EasySession>("/connect-sessions", {
      method: "POST",
      body: JSON.stringify(body),
    });
  },

  getSession(id: string) {
    return easyFetch<EasySession>(`/connect-sessions/${id}`);
  },

  listConnections(params?: { external_ref?: string; include_removed?: boolean }) {
    const q = new URLSearchParams();
    if (params?.external_ref) q.set("external_ref", params.external_ref);
    if (params?.include_removed) q.set("include_removed", "1");
    const suffix = q.toString() ? `?${q}` : "";
    return easyFetch<{ data: EasyConnection[] }>(`/connections${suffix}`);
  },

  getConnection(id: string, credentials = false) {
    return easyFetch<EasyConnection>(`/connections/${id}${credentials ? "?credentials=1" : ""}`);
  },

  getConnectionEvents(id: string, limit = 50) {
    return easyFetch<{ data: Array<{ id: string; type: string; source: string; summary: string; created_at: string }> }>(
      `/connections/${id}/events?limit=${limit}`
    );
  },

  setWebhook(id: string, url: string | null, verify_token?: string) {
    return easyFetch<{ webhook_url: string | null; note?: string }>(`/connections/${id}/webhook`, {
      method: "PUT",
      body: JSON.stringify({ url, verify_token }),
    });
  },

  getInbound(id: string) {
    return easyFetch<{ connection_id: string; mode: string; forward_url: string | null; webhook_url: string | null }>(
      `/connections/${id}/inbound`
    );
  },

  setInbound(id: string, body: { mode?: "direct" | "managed"; forward_url?: string | null; rotate_secret?: boolean }) {
    return easyFetch<{
      connection_id: string;
      mode: string;
      forward_url: string | null;
      webhook_url: string | null;
      forward_secret?: string;
      secret_note?: string;
    }>(`/connections/${id}/inbound`, { method: "PUT", body: JSON.stringify(body) });
  },

  deleteConnection(id: string) {
    return easyFetch<{ removed: boolean }>(`/connections/${id}`, { method: "DELETE" });
  },

  setEventsEndpoint(url: string | null) {
    return easyFetch<{ url: string | null; signing_secret?: string; events: string[] }>("/events-endpoint", {
      method: "PUT",
      body: JSON.stringify({ url }),
    });
  },
};
