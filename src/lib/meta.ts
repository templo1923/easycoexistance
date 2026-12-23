export class MetaError extends Error {
  status: number;
  detail?: unknown;
  constructor(message: string, status: number, detail?: unknown) {
    super(message);
    this.status = status;
    this.detail = detail;
  }
}

export async function metaGet<T>(
  base: string,
  token: string,
  path: string,
  params?: Record<string, string>
): Promise<T> {
  const url = new URL(`${base.replace(/\/$/, "")}${path}`);
  for (const [k, v] of Object.entries(params || {})) url.searchParams.set(k, v);
  const res = await fetch(url, {
    cache: "no-store",
    headers: { Authorization: `Bearer ${token}` },
  });
  const json: any = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new MetaError(json?.error?.message || `Meta respondió ${res.status}`, res.status, json);
  }
  return json as T;
}

export const PHONE_FIELDS = [
  "id",
  "display_phone_number",
  "verified_name",
  "status",
  "quality_rating",
  "name_status",
  "code_verification_status",
  "platform_type",
  "account_mode",
  "is_pin_enabled",
  "is_official_business_account",
  "messaging_limit_tier",
  "throughput",
  "last_onboarded_time",
].join(",");

const PHONE_FIELDS_FALLBACK = [
  "id",
  "display_phone_number",
  "verified_name",
  "status",
  "quality_rating",
  "messaging_limit_tier",
  "throughput",
].join(",");

export const WABA_FIELDS = [
  "id",
  "name",
  "currency",
  "timezone_id",
  "message_template_namespace",
  "account_review_status",
  "business_verification_status",
  "ownership_type",
  "on_behalf_of_business_info",
].join(",");

const WABA_FIELDS_FALLBACK = [
  "id",
  "name",
  "currency",
  "timezone_id",
  "message_template_namespace",
  "account_review_status",
  "business_verification_status",
  "ownership_type",
].join(",");

const WABA_FIELDS_MINIMAL = [
  "id",
  "name",
  "currency",
  "timezone_id",
  "message_template_namespace",
  "account_review_status",
].join(",");

// Meta rechaza toda la consulta si un solo campo no está permitido para el
// token/app (p. ej. tokens de OpenBSP). Reintenta con un set mínimo.
async function metaGetFieldsWithFallback<T>(
  base: string,
  token: string,
  path: string,
  fieldSets: string[]
): Promise<T> {
  let lastError: unknown;
  for (const fields of fieldSets) {
    try {
      return await metaGet<T>(base, token, path, { fields });
    } catch (e) {
      lastError = e;
      if (!(e instanceof MetaError) || e.status !== 400) throw e;
    }
  }
  throw lastError;
}

export type SendingStatus = "AVAILABLE" | "LIMITED" | "BLOCKED";

export type SendingHealth = {
  can_send_message?: SendingStatus;
  entities?: {
    entity_type?: string;
    can_send_message?: SendingStatus;
    errors?: { error_code?: number }[];
  }[];
};

export type PhoneHealth = {
  id: string;
  display_phone_number?: string;
  verified_name?: string;
  status?: string;
  quality_rating?: string;
  name_status?: string;
  code_verification_status?: string;
  platform_type?: string;
  account_mode?: string;
  is_pin_enabled?: boolean;
  is_official_business_account?: boolean;
  messaging_limit_tier?: string;
  throughput?: { level?: string };
  health_status?: SendingHealth;
  last_onboarded_time?: string;
};

export type WabaHealth = {
  id: string;
  name?: string;
  currency?: string;
  timezone_id?: string;
  message_template_namespace?: string;
  account_review_status?: string;
  business_verification_status?: string;
  ownership_type?: string;
  whatsapp_business_manager_messaging_limit?: string | number;
  on_behalf_of_business_info?: { id?: string; name?: string; status?: string; type?: string };
};

function unwrapProfile(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== "object") return {};
  const obj = value as Record<string, unknown>;
  if (Array.isArray(obj.data)) {
    const first = obj.data[0];
    return first && typeof first === "object" ? (first as Record<string, unknown>) : {};
  }
  return obj;
}

export async function getHealth(base: string, token: string, phoneNumberId: string, wabaId: string): Promise<{
  phone: Partial<PhoneHealth> & { error?: string };
  waba: Partial<WabaHealth> & { error?: string };
  profile: Record<string, unknown>;
  blocked: { data?: unknown[]; error?: string };
}> {
  const [phone, waba, profile, blocked, sending, messagingLimit] = await Promise.allSettled([
    metaGetFieldsWithFallback<PhoneHealth>(base, token, `/${phoneNumberId}`, [
      PHONE_FIELDS,
      PHONE_FIELDS_FALLBACK,
      "id,display_phone_number,verified_name,quality_rating",
    ]),
    metaGetFieldsWithFallback<WabaHealth>(base, token, `/${wabaId}`, [
      WABA_FIELDS,
      WABA_FIELDS_FALLBACK,
      WABA_FIELDS_MINIMAL,
    ]),
    metaGet<Record<string, unknown>>(base, token, `/${phoneNumberId}/whatsapp_business_profile`, {
      fields: "about,address,description,email,profile_picture_url,websites,vertical",
    }),
    metaGet<{ data?: unknown[] }>(base, token, `/${phoneNumberId}/block_users`, { fields: "id,wa_id" }),
    metaGet<{ health_status?: SendingHealth }>(base, token, `/${phoneNumberId}`, { fields: "health_status" }),
    metaGet<Pick<WabaHealth, "whatsapp_business_manager_messaging_limit">>(
      base, token, `/${wabaId}`, { fields: "whatsapp_business_manager_messaging_limit" }
    ),
  ]);
  return {
    phone: {
      ...(phone.status === "fulfilled" ? phone.value : { error: "No se pudieron consultar los datos del número." }),
      health_status: sending.status === "fulfilled" ? sending.value.health_status : undefined,
    },
    waba: {
      ...(waba.status === "fulfilled" ? waba.value : { error: "No se pudieron consultar los datos de la cuenta de WhatsApp." }),
      whatsapp_business_manager_messaging_limit: messagingLimit.status === "fulfilled"
        ? messagingLimit.value.whatsapp_business_manager_messaging_limit
        : undefined,
    },
    profile:
      profile.status === "fulfilled"
        ? unwrapProfile(profile.value)
        : { error: "No se pudo consultar el perfil del negocio." },
    blocked: blocked.status === "fulfilled" ? blocked.value : { error: "No se pudieron consultar los contactos bloqueados." },
  };
}

export type ConversationAnalytics = {
  conversation_analytics?: {
    data?: Array<{
      start?: number;
      end?: number;
      conversation_analytics?: {
        conversation_categories?: Array<{
          conversation_category?: string;
          conversation_types?: Array<{
            conversation_type?: string;
            conversation_dimensions?: Array<{
              conversation_direction?: string;
              conversation?: { conversation_count?: number; cost?: number };
              conversation_count?: number;
              cost?: number;
            }>;
          }>;
        }>;
      };
    }>;
  };
  data?: unknown[];
};

export async function getConversationAnalytics(
  base: string,
  token: string,
  wabaId: string,
  opts: {
    start: number;
    end: number;
    granularity?: "HALF_HOUR" | "DAILY" | "MONTHLY";
    phoneNumbers?: string[];
  }
) {
  const granularity = opts.granularity || "DAILY";
  const phones = JSON.stringify(opts.phoneNumbers || []);
  const fields = [
    `conversation_analytics.start(${opts.start})`,
    `end(${opts.end})`,
    `granularity(${granularity})`,
    `phone_numbers(${phones})`,
    'dimensions(["CONVERSATION_CATEGORY"])',
  ].join(".");
  return metaGet<ConversationAnalytics>(base, token, `/${wabaId}`, { fields });
}

export async function listTemplates(base: string, token: string, wabaId: string) {
  const data: any[] = [];
  let after: string | undefined;
  for (let page = 0; page < 50; page += 1) {
    const res = await metaGet<{ data?: any[]; paging?: { next?: string; cursors?: { after?: string } } }>(
      base,
      token,
      `/${wabaId}/message_templates`,
      {
        fields:
          "id,name,language,category,status,components,quality_score,rejected_reason,previous_category,parameter_format",
        limit: "200",
        ...(after ? { after } : {}),
      }
    );
    data.push(...(res.data || []));
    if (!res.paging?.next || !res.paging.cursors?.after) break;
    after = res.paging.cursors.after;
  }
  return { data };
}

export async function createTemplate(
  base: string,
  token: string,
  wabaId: string,
  body: Record<string, unknown>
) {
  const url = new URL(`${base.replace(/\/$/, "")}/${wabaId}/message_templates`);
  url.searchParams.set("access_token", token);
  const res = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const json: any = await res.json().catch(() => ({}));
  if (!res.ok) throw new MetaError(json?.error?.message || `Meta respondió ${res.status}`, res.status, json);
  return json;
}

export async function deleteTemplate(
  base: string,
  token: string,
  wabaId: string,
  opts: { name: string; hsmId?: string | null }
) {
  const url = new URL(`${base.replace(/\/$/, "")}/${wabaId}/message_templates`);
  if (opts.hsmId) url.searchParams.set("hsm_id", opts.hsmId);
  else url.searchParams.set("name", opts.name);
  url.searchParams.set("access_token", token);
  const res = await fetch(url, { method: "DELETE" });
  const json: any = await res.json().catch(() => ({}));
  if (!res.ok) throw new MetaError(json?.error?.message || `Meta respondió ${res.status}`, res.status, json);
  return json;
}
