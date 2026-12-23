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
  "is_on_biz_app",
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
      return await metaGet<T>(base, token, path, fields ? { fields } : undefined);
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
    id?: string;
    entity_type?: string;
    can_send_message?: SendingStatus;
    errors?: { error_code?: number }[];
  }[];
};

type MetaSendingHealth = Omit<SendingHealth, "entities"> & {
  entities?: {
    id?: string;
    entity_type?: string;
    can_send_message?: SendingStatus;
    errors?: { error_code?: number; error_description?: string; possible_solution?: string }[];
  }[];
};

function summarizeSending(health?: MetaSendingHealth) {
  const entities = Array.isArray(health?.entities) ? health.entities : [];
  let paymentBlocked = false;
  const safeEntities = entities.map((entity) => {
    const errors = Array.isArray(entity.errors) ? entity.errors : [];
    const visibleErrors = errors
      .filter((error) => error.error_code !== 138024 && error.error_code !== 138025 &&
        !/\bSIP\b/i.test(`${error.error_description ?? ""} ${error.possible_solution ?? ""}`))
      .map((error) => {
        if (error.error_code === 141006 || /payment method/i.test(error.error_description ?? "")) {
          paymentBlocked = true;
          return { error_code: 141006 };
        }
        return { error_code: error.error_code };
      });
    return {
      id: ["PHONE_NUMBER", "WABA"].includes(entity.entity_type ?? "") ? entity.id : undefined,
      entity_type: entity.entity_type,
      can_send_message: entity.can_send_message,
      errors: visibleErrors,
    };
  });
  const sending = health ? { can_send_message: health.can_send_message, entities: safeEntities } : undefined;
  return { sending, paymentBlocked };
}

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
  is_on_biz_app?: boolean;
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
  diagnosis: {
    payment: "blocked" | "associated" | "missing" | "unknown";
    numberInAccount: "confirmed" | "mismatch" | "unknown";
  };
}> {
  const [phone, waba, profile, blocked, sending, messagingLimit, funding, numbers] = await Promise.allSettled([
    metaGetFieldsWithFallback<PhoneHealth>(base, token, `/${phoneNumberId}`, [
      PHONE_FIELDS,
      PHONE_FIELDS.split(",").filter((field) => field !== "is_on_biz_app").join(","),
      PHONE_FIELDS_FALLBACK,
      "id,display_phone_number,verified_name,quality_rating",
    ]),
    metaGetFieldsWithFallback<WabaHealth>(base, token, `/${wabaId}`, [
      WABA_FIELDS,
      WABA_FIELDS_FALLBACK,
      WABA_FIELDS_MINIMAL,
    ]),
    metaGetFieldsWithFallback<Record<string, unknown>>(base, token, `/${phoneNumberId}/whatsapp_business_profile`, [
      "about,address,description,email,profile_picture_url,websites,vertical",
      "",
    ]),
    metaGet<{ data?: unknown[] }>(base, token, `/${phoneNumberId}/block_users`, { fields: "id,wa_id" }),
    metaGet<{ id?: string; health_status?: MetaSendingHealth }>(base, token, `/${phoneNumberId}`, { fields: "id,health_status" }),
    metaGet<Pick<WabaHealth, "whatsapp_business_manager_messaging_limit">>(
      base, token, `/${wabaId}`, { fields: "whatsapp_business_manager_messaging_limit" }
    ),
    metaGet<{ id?: string; primary_funding_id?: string | number }>(base, token, `/${wabaId}`, {
      fields: "id,primary_funding_id",
    }),
    metaGet<{ data?: { id?: string }[]; paging?: { next?: string } }>(base, token, `/${wabaId}/phone_numbers`, {
      fields: "id",
      limit: "100",
    }),
  ]);
  const { sending: sendingHealth, paymentBlocked } = summarizeSending(
    sending.status === "fulfilled" && sending.value.id === phoneNumberId ? sending.value.health_status : undefined
  );
  const fundingInfo = funding.status === "fulfilled" && funding.value.id === wabaId ? funding.value : null;
  const fundingId = fundingInfo?.primary_funding_id;
  const hasFunding = typeof fundingId === "string" ? Boolean(fundingId.trim()) : Number.isFinite(fundingId);
  const healthAccountId = sendingHealth?.entities.find((entity) => entity.entity_type === "WABA")?.id;
  const phoneList = numbers.status === "fulfilled" ? numbers.value : null;
  let numberInAccount: "confirmed" | "mismatch" | "unknown" = "unknown";
  if (healthAccountId && healthAccountId !== wabaId) {
    numberInAccount = "mismatch";
  } else if (Array.isArray(phoneList?.data)) {
    if (phoneList.data.some((number) => number.id === phoneNumberId)) numberInAccount = "confirmed";
    else if (!phoneList.paging?.next && phoneList.data.every((number) => number.id)) numberInAccount = "mismatch";
  } else if (healthAccountId === wabaId) {
    numberInAccount = "confirmed";
  }

  return {
    diagnosis: {
      payment: paymentBlocked ? "blocked" : fundingInfo ? (hasFunding ? "associated" : "missing") : "unknown",
      numberInAccount,
    },
    phone: {
      ...(phone.status === "fulfilled" ? phone.value : { error: "No se pudieron consultar los datos del número." }),
      health_status: sendingHealth,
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
