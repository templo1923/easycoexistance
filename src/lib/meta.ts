export class MetaError extends Error {
  status: number;
  detail?: unknown;
  code?: number;
  subcode?: number;
  fbtraceId?: string;
  constructor(message: string, status: number, detail?: unknown) {
    super(message);
    this.status = status;
    this.detail = detail;
    const err = (
      detail as
        | { error?: { code?: unknown; error_subcode?: unknown; fbtrace_id?: unknown } }
        | undefined
    )?.error;
    this.code = typeof err?.code === "number" ? err.code : undefined;
    this.subcode = typeof err?.error_subcode === "number" ? err.error_subcode : undefined;
    this.fbtraceId = typeof err?.fbtrace_id === "string" ? err.fbtrace_id : undefined;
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
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 8000);
  let res: Response;
  try {
    res = await fetch(url, {
      cache: "no-store",
      headers: { Authorization: `Bearer ${token}` },
      signal: controller.signal,
    });
  } catch (e) {
    if (controller.signal.aborted) throw new MetaError("Meta no respondió en 8 segundos", 0);
    throw e;
  } finally {
    clearTimeout(timer);
  }
  const json: any = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new MetaError(json?.error?.message || `Meta respondió ${res.status}`, res.status, json);
  }
  return json as T;
}

const PROVIDER_MENTIONS =
  /\b(?:[\w-]+\.)*(?:openbsp\.dev|easycoexistence\.com)\b|\b(?:OpenBSP|EasyCoexistence)\b/gi;

function cleanMetaText(value: unknown, max = 240): string | undefined {
  if (typeof value !== "string") return undefined;
  const cleaned = value.replace(PROVIDER_MENTIONS, "WhatsApp").replace(/\s+/g, " ").trim();
  if (!cleaned) return undefined;
  return cleaned.length > max ? `${cleaned.slice(0, max - 1)}…` : cleaned;
}

export const PHONE_FIELDS = [
  "id",
  "display_phone_number",
  "verified_name",
  "status",
  "quality_rating",
  "name_status",
  "new_display_name",
  "new_name_status",
  "code_verification_status",
  "platform_type",
  "account_mode",
  "is_on_biz_app",
  "is_pin_enabled",
  "is_official_business_account",
  "messaging_limit_tier",
  "whatsapp_business_manager_messaging_limit",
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
  "country",
  "status",
  "whatsapp_business_manager_messaging_limit",
  "marketing_messages_onboarding_status",
  "is_enabled_for_insights",
  "primary_funding_id",
  "primary_business_location",
  "service_pricing_policy",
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
  "status",
  "primary_funding_id",
].join(",");

const WABA_FIELDS_MINIMAL = [
  "id",
  "name",
  "currency",
  "timezone_id",
  "message_template_namespace",
  "account_review_status",
].join(",");

type FieldResult<T> = {
  value: T;
  fieldsUsed: string;
  degraded: boolean;
};

// Meta rechaza toda la consulta si un solo campo no está permitido para el
// token/app. Reintenta con un set mínimo y reporta si hubo degradación.
async function metaGetFieldsWithFallback<T>(
  base: string,
  token: string,
  path: string,
  fieldSets: string[]
): Promise<FieldResult<T>> {
  let lastError: unknown;
  for (let index = 0; index < fieldSets.length; index += 1) {
    const fields = fieldSets[index];
    try {
      const value = await metaGet<T>(base, token, path, fields ? { fields } : undefined);
      return { value, fieldsUsed: fields, degraded: index > 0 };
    } catch (e) {
      lastError = e;
      if (!(e instanceof MetaError) || e.status !== 400) throw e;
    }
  }
  throw lastError;
}

export type SendingStatus = "AVAILABLE" | "LIMITED" | "BLOCKED";

export type SendingError = {
  error_code?: number;
  description?: string;
  solution?: string;
};

export type SendingHealth = {
  can_send_message?: SendingStatus;
  entities?: {
    id?: string;
    entity_type?: string;
    can_send_message?: SendingStatus;
    errors?: SendingError[];
    additional_info?: string[];
  }[];
};

type MetaSendingHealth = {
  can_send_message?: SendingStatus;
  entities?: {
    id?: string;
    entity_type?: string;
    can_send_message?: SendingStatus;
    errors?: { error_code?: number; error_description?: string; possible_solution?: string }[];
    additional_info?: unknown;
  }[];
};

const KNOWN_HEALTH_ERRORS: Record<number, { description: string; solution: string }> = {
  141006: {
    description: "Hay un error con el método de pago. Bloquea las conversaciones iniciadas por el negocio.",
    solution: "Agrega o corrige el método de pago de la cuenta.",
  },
  141010: {
    description: "El negocio no ha pasado la verificación.",
    solution: "Inicia o resuelve la verificación en la configuración del negocio.",
  },
  141002: {
    description: "La plantilla no está aprobada.",
    solution: "Edita la plantilla o apela la decisión de revisión.",
  },
};

const DISPLAY_NAME_NOT_APPROVED = /display name has not been approved/i;

function additionalInfoText(value: unknown) {
  const items = Array.isArray(value) ? value : typeof value === "string" ? [value] : [];
  return items
    .map((item) => {
      const raw = cleanMetaText(item, 260);
      if (!raw) return undefined;
      return DISPLAY_NAME_NOT_APPROVED.test(raw)
        ? "El nombre para mostrar aún no está aprobado. El límite aumentará cuando Meta lo apruebe."
        : raw;
    })
    .filter((item): item is string => Boolean(item))
    .slice(0, 3);
}

function summarizeSending(health?: MetaSendingHealth) {
  const entities = Array.isArray(health?.entities) ? health.entities : [];
  let paymentBlocked = false;
  const businessId = entities.find((entity) => entity.entity_type === "BUSINESS")?.id;
  const safeEntities = entities.map((entity) => {
    const errors = Array.isArray(entity.errors) ? entity.errors : [];
    if (
      errors.some(
        (error) => error.error_code === 141006 || /payment method/i.test(error.error_description ?? "")
      )
    ) {
      paymentBlocked = true;
    }
    const visibleErrors = errors
      .filter(
        (error) =>
          error.error_code !== 138024 &&
          error.error_code !== 138025 &&
          !/\bSIP\b/i.test(`${error.error_description ?? ""} ${error.possible_solution ?? ""}`)
      )
      .slice(0, 3)
      .map((error) => {
        const known =
          typeof error.error_code === "number" ? KNOWN_HEALTH_ERRORS[error.error_code] : undefined;
        if (error.error_code === 141006 || /payment method/i.test(error.error_description ?? "")) {
          return { error_code: 141006, ...known };
        }
        return {
          error_code: typeof error.error_code === "number" ? error.error_code : undefined,
          description: known?.description ?? cleanMetaText(error.error_description, 220),
          solution: known?.solution ?? cleanMetaText(error.possible_solution, 220),
        };
      });
    const additional = additionalInfoText(entity.additional_info);
    return {
      id: entity.id,
      entity_type: entity.entity_type,
      can_send_message: entity.can_send_message,
      errors: visibleErrors,
      ...(additional.length ? { additional_info: additional } : {}),
    };
  });
  const sending = health ? { can_send_message: health.can_send_message, entities: safeEntities } : undefined;
  return { sending, paymentBlocked, businessId };
}

export type PhoneHealth = {
  id: string;
  display_phone_number?: string;
  verified_name?: string;
  status?: string;
  quality_rating?: string;
  name_status?: string;
  new_display_name?: string;
  new_name_status?: string;
  code_verification_status?: string;
  platform_type?: string;
  account_mode?: string;
  is_on_biz_app?: boolean;
  is_pin_enabled?: boolean;
  is_official_business_account?: boolean;
  messaging_limit_tier?: string;
  whatsapp_business_manager_messaging_limit?: string;
  throughput?: { level?: string };
  health_status?: SendingHealth;
  last_onboarded_time?: string;
  search_visibility?: string;
  username?: string;
  country_code?: string;
  country_dial_code?: string;
  unified_cert_status?: string;
  host_platform?: string;
  certificate_present?: boolean;
  conversational_automation?: unknown;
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
  country?: string;
  status?: string;
  whatsapp_business_manager_messaging_limit?: string | number;
  marketing_messages_onboarding_status?: string;
  is_enabled_for_insights?: boolean;
  primary_funding_id?: string | number;
  primary_business_location?: unknown;
  service_pricing_policy?: unknown;
  owner_business_info?: unknown;
  on_behalf_of_business_info?: unknown;
  owner_business?: { id?: string; name?: string };
  health_status?: SendingHealth;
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

export type HealthCheckState = "ok" | "review" | "blocked" | "unknown" | "info";
export type HealthCheckGroup = "connection" | "token" | "webhook" | "account" | "health";
export type HealthCheck = {
  id: string;
  group: HealthCheckGroup;
  label: string;
  state: HealthCheckState;
  detail: string;
  source?: "meta" | "inferred" | "unknown";
};

export type TokenSummary = {
  debug: "valid" | "invalid" | "unknown";
  is_valid?: boolean;
  functional?: boolean;
  expiresAt?: string | null;
  dataAccessExpiresAt?: string | null;
  permissionState: "ok" | "missing" | "unknown";
  granted: string[];
  missing: string[];
  owner?: { id?: string; name?: string };
  subscribedApp?: { id?: string; name?: string };
  debugError?: { status?: number; code?: number; subcode?: number; message?: string };
  note?: string;
};

export type WebhookSummary = {
  state: "match" | "different" | "configured" | "missing" | "unknown";
  source: "phone_number" | "subscription" | "account" | "application" | null;
  levels: {
    phoneNumber: boolean;
    subscriptionOverride: boolean;
    account: boolean;
    application: boolean;
  };
  levelsDetail?: Array<{
    source: NonNullable<WebhookSummary["source"]>;
    configured: boolean;
    url?: string;
    matchesExpected?: boolean;
  }>;
  conflicts?: string[];
  note?: string;
};

export type SubscriptionSummary = {
  state: "subscribed" | "none" | "unknown";
  appCount: number;
  expectedAppSubscribed?: boolean;
  apps?: Array<{ id?: string; name?: string; link?: string; overrideCallbackUrl?: string }>;
  note?: string;
};

export type BusinessSummary = {
  id?: string;
  name?: string;
  status?: string;
  source?: "business" | "waba" | "health";
  ownerBusiness?: { id?: string; name?: string };
  onBehalfOfBusiness?: { id?: string; name?: string };
  note?: string;
};

export type TemplatesSummary = {
  state: "available" | "none" | "unknown";
  approved: number;
  partial: boolean;
  categories: string[];
  languages: string[];
  counts?: Record<string, number>;
  quality?: Record<string, number>;
  total?: number;
  approvedTemplates?: Array<{ name?: string; language?: string; category?: string; quality?: string }>;
  rejectedTemplates?: Array<{ name?: string; language?: string; reason?: string }>;
  pendingTemplates?: Array<{ name?: string; language?: string; category?: string }>;
  note?: string;
};

export type ProfileSummary = {
  loaded: boolean;
  fields: string[];
  values?: {
    about?: string;
    address?: string;
    description?: string;
    email?: string;
    vertical?: string;
    websites?: string[];
    hasPhoto?: boolean;
  };
  missing?: string[];
  note?: string;
};

export type BlockedSummary = {
  state: "available" | "unknown";
  count: number;
  note?: string;
};

export type FieldProvenance = {
  phone: { degraded: boolean; fieldsUsed?: string };
  waba: { degraded: boolean; fieldsUsed?: string };
  profile: { degraded: boolean; fieldsUsed?: string };
};

export type OverallState = "green" | "yellow" | "red" | "gray";
export type OverallSummary = {
  state: OverallState;
  checkedAt: string;
  reasons: string[];
};

export type HealthContext = {
  expectedWebhookUrl?: string | null;
  expectedAppId?: string | null;
  connectionType?: string | null;
};

export type HealthResult = {
  phone: Partial<PhoneHealth> & { error?: string };
  waba: Partial<WabaHealth> & { error?: string };
  profile: Record<string, unknown>;
  blocked: { data?: unknown[]; error?: string };
  diagnosis: {
    payment: "blocked" | "associated" | "missing" | "unknown";
    numberInAccount: "confirmed" | "mismatch" | "unknown";
    mode: "coexistence" | "dedicated" | "unknown";
    connectionTypeMismatch: boolean;
    accountReviewStatus?: string;
    businessVerificationStatus?: string;
    marketingOnboardingStatus?: string;
  };
  checks: HealthCheck[];
  token: TokenSummary;
  webhook: WebhookSummary;
  subscription: SubscriptionSummary;
  business: BusinessSummary;
  templatesSummary: TemplatesSummary;
  profileSummary: ProfileSummary;
  blockedSummary?: BlockedSummary;
  fieldProvenance?: FieldProvenance;
  overall?: OverallSummary;
  checkedAt?: string;
};

const REQUIRED_PERMISSIONS = ["whatsapp_business_management", "whatsapp_business_messaging"] as const;

const BUSINESS_VERIFICATION_LABELS: Record<string, string> = {
  verified: "verificado",
  not_verified: "no verificado",
  pending: "pendiente",
  pending_need_more_info: "pendiente de más información",
  rejected: "rechazado",
  revoked: "revocado",
  expired: "vencido",
};

const HEALTH_STATE_LABELS: Record<string, string> = {
  AVAILABLE: "Disponible",
  LIMITED: "Limitado",
  BLOCKED: "Bloqueado",
};

const HEALTH_ENTITY_LABELS: Record<string, string> = {
  PHONE_NUMBER: "Número",
  WABA: "Cuenta de WhatsApp",
  BUSINESS: "Negocio",
  APP: "Aplicación",
  TEMPLATE: "Plantilla",
  MESSAGE_TEMPLATE: "Plantilla",
};

const WEBHOOK_SOURCE_LABELS: Record<NonNullable<WebhookSummary["source"]>, string> = {
  phone_number: "Número",
  subscription: "Suscripción de la app a la cuenta",
  account: "Cuenta de WhatsApp",
  application: "Aplicación",
};

const BLOCKED_PHONE_STATUSES = ["BANNED", "DELETED", "MIGRATED", "RESTRICTED"];

function webhookKey(value?: string | null) {
  if (!value) return null;
  try {
    const url = new URL(value);
    if (url.protocol !== "https:") return null;
    const params = [...url.searchParams.entries()].sort(([a], [b]) => a.localeCompare(b));
    const query = params.length ? `?${new URLSearchParams(params).toString()}` : "";
    return `${url.origin}${url.pathname.replace(/\/$/, "")}${query}`;
  } catch {
    return null;
  }
}

function webhookMatches(expected: string | null, value?: string | null) {
  const a = webhookKey(expected);
  const b = webhookKey(value);
  return Boolean(a && b && a === b);
}

function businessInfo(value: unknown): { id?: string; name?: string } | undefined {
  if (!value || typeof value !== "object") return undefined;
  const obj = value as Record<string, unknown>;
  const id = [obj.id, obj.business_id, obj.businessId].find(
    (item): item is string => typeof item === "string" && item.trim().length > 0
  );
  const name = [obj.name, obj.business_name, obj.businessName].find(
    (item): item is string => typeof item === "string" && item.trim().length > 0
  );
  return id || name ? { ...(id ? { id } : {}), ...(name ? { name } : {}) } : undefined;
}

function businessInfoText(label: string, info?: { id?: string; name?: string }) {
  if (!info?.id && !info?.name) return "";
  return `${label}: ${[info.name, info.id ? `ID ${info.id}` : ""].filter(Boolean).join(" · ")}`;
}

function maskUrl(value?: string | null) {
  if (!value) return undefined;
  try {
    const url = new URL(value);
    const query = [...url.searchParams.keys()].map((key) => `${key}=•••`).join("&");
    return `${url.origin}${url.pathname}${query ? `?${query}` : ""}`;
  } catch {
    return cleanMetaText(value, 180);
  }
}

function formatUtcSeconds(seconds: number) {
  return `${new Date(seconds * 1000).toISOString().slice(0, 16).replace("T", " ")} UTC`;
}

function isoFromSeconds(seconds: number | null) {
  return typeof seconds === "number" && Number.isFinite(seconds) && seconds > 0
    ? new Date(seconds * 1000).toISOString()
    : null;
}

const CRITICAL_CHECK_IDS = new Set([
  "phone_access",
  "phone_status",
  "sending_health",
  "account_sending_health",
  "payment_method",
  "number_in_account",
  "webhook_url",
  "subscribed_app",
  "token_permissions",
]);

function computeOverall(checks: HealthCheck[]): OverallSummary {
  const checkedAt = new Date().toISOString();
  const blocked = checks.filter((check) => check.state === "blocked");
  if (blocked.length) {
    return { state: "red", checkedAt, reasons: blocked.map((check) => check.label).slice(0, 4) };
  }
  const unknownCritical = checks.filter(
    (check) => CRITICAL_CHECK_IDS.has(check.id) && check.state === "unknown"
  );
  if (unknownCritical.length) {
    return { state: "gray", checkedAt, reasons: unknownCritical.map((check) => check.label).slice(0, 4) };
  }
  const review = checks.filter((check) => check.state === "review");
  if (review.length) {
    return { state: "yellow", checkedAt, reasons: review.map((check) => check.label).slice(0, 4) };
  }
  return { state: "green", checkedAt, reasons: [] };
}

export async function getHealth(
  base: string,
  token: string,
  phoneNumberId: string,
  wabaId: string,
  context?: HealthContext
): Promise<HealthResult> {
  const [
    phoneRes,
    wabaRes,
    profileRes,
    blockedRes,
    sendingRes,
    wabaSendingRes,
    messagingLimitRes,
    fundingRes,
    numbersRes,
    permissionsRes,
    webhookRes,
    subscriptionRes,
    templatesRes,
    debugRes,
    meRes,
    wabaMetaRes,
    phoneExtraRes,
    wabaOwnerRes,
    certificateRes,
    activitiesRes,
  ] = await Promise.allSettled([
    metaGetFieldsWithFallback<PhoneHealth>(base, token, `/${phoneNumberId}`, [
      PHONE_FIELDS,
      PHONE_FIELDS.split(",")
        .filter((field) => field !== "is_on_biz_app" && field !== "whatsapp_business_manager_messaging_limit")
        .join(","),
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
    metaGet<{ data?: unknown[] }>(base, token, `/${phoneNumberId}/block_users`, { fields: "id" }),
    metaGet<{ id?: string; health_status?: MetaSendingHealth }>(base, token, `/${phoneNumberId}`, {
      fields: "id,health_status",
    }),
    metaGet<{ id?: string; health_status?: MetaSendingHealth }>(base, token, `/${wabaId}`, {
      fields: "id,health_status",
    }),
    metaGet<Pick<WabaHealth, "id" | "whatsapp_business_manager_messaging_limit">>(
      base,
      token,
      `/${wabaId}`,
      { fields: "id,whatsapp_business_manager_messaging_limit" }
    ),
    metaGet<{ id?: string; primary_funding_id?: string | number }>(base, token, `/${wabaId}`, {
      fields: "id,primary_funding_id",
    }),
    metaGetFieldsWithFallback<{
      data?: Array<{
        id?: string;
        display_phone_number?: string;
        verified_name?: string;
        status?: string;
        quality_rating?: string;
        name_status?: string;
        platform_type?: string;
        account_mode?: string;
        is_official_business_account?: boolean;
        last_onboarded_time?: string;
      }>;
      paging?: { next?: string };
    }>(base, token, `/${wabaId}/phone_numbers`, [
      "id,display_phone_number,verified_name,status,quality_rating,name_status,platform_type,account_mode,is_official_business_account,last_onboarded_time",
      "id,display_phone_number,verified_name,status,quality_rating",
    ]),
    metaGet<{ data?: { permission?: string; status?: string }[] }>(base, token, "/me/permissions"),
    metaGet<{
      id?: string;
      webhook_configuration?: {
        phone_number?: string;
        whatsapp_business_account?: string;
        application?: string;
      };
    }>(base, token, `/${phoneNumberId}`, { fields: "id,webhook_configuration" }),
    metaGet<{
      data?: Array<{
        id?: string;
        override_callback_uri?: string;
        whatsapp_business_api_data?: { id?: string; name?: string; link?: string };
      }>;
    }>(base, token, `/${wabaId}/subscribed_apps`),
    metaGet<{
      data?: Array<{
        id?: string;
        name?: string;
        status?: string;
        category?: string;
        language?: string;
        quality_score?: string | { score?: string; date?: number };
        rejected_reason?: string;
        last_updated_time?: string;
      }>;
      paging?: { next?: string };
    }>(base, token, `/${wabaId}/message_templates`, {
      fields: "id,name,status,category,language,quality_score,rejected_reason,last_updated_time",
      limit: "200",
    }),
    metaGet<{
      data?: {
        is_valid?: boolean;
        expires_at?: number;
        data_access_expires_at?: number;
        scopes?: unknown;
        granular_scopes?: Array<{ scope?: string; target_ids?: string[] }>;
        app_id?: string;
        type?: string;
      };
    }>(base, token, "/debug_token", { input_token: token }),
    metaGet<{ id?: string; name?: string }>(base, token, "/me", { fields: "id,name" }),
    metaGet<Partial<WabaHealth>>(base, token, `/${wabaId}`, {
      fields:
        "id,name,currency,timezone_id,account_review_status,business_verification_status,ownership_type,status",
    }),
    metaGetFieldsWithFallback<Partial<PhoneHealth>>(base, token, `/${phoneNumberId}`, [
      "id,search_visibility,username,country_code,country_dial_code,unified_cert_status,host_platform,conversational_automation",
      "id,search_visibility,conversational_automation",
      "id,search_visibility",
      "id,username",
    ]),
    metaGetFieldsWithFallback<Partial<WabaHealth>>(base, token, `/${wabaId}`, [
      "id,owner_business_info,on_behalf_of_business_info,owner_business",
      "id,owner_business_info,on_behalf_of_business_info",
      "id,owner_business",
    ]),
    metaGet<{ id?: string; certificate?: string }>(base, token, `/${phoneNumberId}`, {
      fields: "id,certificate",
    }),
    metaGet<{
      data?: Array<{ category?: string; event_type?: string; timestamp?: string | number }>;
      paging?: { next?: string };
    }>(base, token, `/${wabaId}/activities`, {
      fields: "id,category,event_type,timestamp",
      limit: "5",
    }),
  ]);

  const phoneFieldResult = phoneRes.status === "fulfilled" ? phoneRes.value : null;
  const phoneBase = phoneFieldResult?.value ?? null;
  const phoneReadable = Boolean(phoneBase && phoneBase.id === phoneNumberId);
  const phone: Partial<PhoneHealth> & { error?: string } = phoneReadable
    ? { ...phoneBase }
    : {
        error: phoneBase
          ? "Meta no devolvió los datos del número solicitado."
          : "No se pudieron consultar los datos del número.",
      };

  const wabaFieldResult = wabaRes.status === "fulfilled" ? wabaRes.value : null;
  const wabaBase = wabaFieldResult?.value ?? null;
  const wabaReadable = Boolean(wabaBase && wabaBase.id === wabaId);
  const messagingLimit =
    messagingLimitRes.status === "fulfilled" && messagingLimitRes.value.id === wabaId
      ? messagingLimitRes.value.whatsapp_business_manager_messaging_limit
      : undefined;
  const waba: Partial<WabaHealth> & { error?: string } = wabaReadable
    ? {
        ...wabaBase,
        ...(wabaBase!.whatsapp_business_manager_messaging_limit === undefined && messagingLimit !== undefined
          ? { whatsapp_business_manager_messaging_limit: messagingLimit }
          : {}),
      }
    : {
        error: wabaBase
          ? "Meta no devolvió los datos de la cuenta de WhatsApp solicitada."
          : "No se pudieron consultar los datos de la cuenta de WhatsApp.",
      };

  if (wabaMetaRes.status === "fulfilled" && wabaMetaRes.value.id === wabaId && wabaReadable) {
    const meta = wabaMetaRes.value;
    if (waba.name === undefined) waba.name = meta.name;
    if (waba.currency === undefined) waba.currency = meta.currency;
    if (waba.timezone_id === undefined) waba.timezone_id = meta.timezone_id;
    if (waba.account_review_status === undefined) waba.account_review_status = meta.account_review_status;
    if (waba.business_verification_status === undefined) {
      waba.business_verification_status = meta.business_verification_status;
    }
    if (waba.ownership_type === undefined) waba.ownership_type = meta.ownership_type;
    if (waba.status === undefined) waba.status = meta.status;
  }

  if (phoneExtraRes.status === "fulfilled" && phoneExtraRes.value.value.id === phoneNumberId && phoneReadable) {
    const extra = phoneExtraRes.value.value;
    if (phone.search_visibility === undefined) phone.search_visibility = extra.search_visibility;
    if (phone.username === undefined) phone.username = extra.username;
    if (phone.country_code === undefined) phone.country_code = extra.country_code;
    if (phone.country_dial_code === undefined) phone.country_dial_code = extra.country_dial_code;
    if (phone.unified_cert_status === undefined) phone.unified_cert_status = extra.unified_cert_status;
    if (phone.host_platform === undefined) phone.host_platform = extra.host_platform;
    if (phone.conversational_automation === undefined) {
      phone.conversational_automation = extra.conversational_automation;
    }
  }
  if (certificateRes.status === "fulfilled" && certificateRes.value.id === phoneNumberId && phoneReadable) {
    phone.certificate_present = Boolean(certificateRes.value.certificate);
  }
  if (wabaOwnerRes.status === "fulfilled" && wabaOwnerRes.value.value.id === wabaId && wabaReadable) {
    const extra = wabaOwnerRes.value.value;
    if (waba.owner_business_info === undefined) waba.owner_business_info = extra.owner_business_info;
    if (waba.on_behalf_of_business_info === undefined) {
      waba.on_behalf_of_business_info = extra.on_behalf_of_business_info;
    }
    if (waba.owner_business === undefined) waba.owner_business = extra.owner_business;
  }

  const profileFieldResult = profileRes.status === "fulfilled" ? profileRes.value : null;
  const profile: Record<string, unknown> = profileFieldResult
    ? unwrapProfile(profileFieldResult.value)
    : { error: "No se pudo consultar el perfil del negocio." };

  const blockedCount =
    blockedRes.status === "fulfilled" && Array.isArray(blockedRes.value.data)
      ? blockedRes.value.data.length
      : 0;
  const blocked =
    blockedRes.status === "fulfilled"
      ? { data: Array.from({ length: blockedCount }, () => ({})) }
      : { error: "No se pudieron consultar los contactos bloqueados." };
  const blockedSummary: BlockedSummary =
    blockedRes.status === "fulfilled"
      ? { state: "available", count: blockedCount }
      : { state: "unknown", count: 0, note: "No se pudieron consultar los contactos bloqueados." };

  const sendingRaw =
    sendingRes.status === "fulfilled" && sendingRes.value.id === phoneNumberId
      ? sendingRes.value.health_status
      : undefined;
  const wabaSendingRaw =
    wabaSendingRes.status === "fulfilled" && wabaSendingRes.value.id === wabaId
      ? wabaSendingRes.value.health_status
      : undefined;
  const phoneSending = summarizeSending(sendingRaw);
  const wabaSending = summarizeSending(wabaSendingRaw);
  const sendingHealth = phoneSending.sending;
  const wabaSendingHealth = wabaSending.sending;
  const paymentBlocked = phoneSending.paymentBlocked || wabaSending.paymentBlocked;
  const healthBusinessId = phoneSending.businessId || wabaSending.businessId;
  const healthEntities = Array.isArray(sendingHealth?.entities) ? sendingHealth.entities : [];

  const fundingInfo =
    fundingRes.status === "fulfilled" && fundingRes.value.id === wabaId ? fundingRes.value : null;
  const fundingId = fundingInfo?.primary_funding_id ?? waba.primary_funding_id;
  const hasFunding = typeof fundingId === "string" ? Boolean(fundingId.trim()) : Number.isFinite(fundingId);
  const fundingReadable = Boolean(fundingInfo || wabaReadable);

  const healthAccountId = healthEntities.find((entity) => entity.entity_type === "WABA")?.id;
  const phoneEntity = healthEntities.find((entity) => entity.entity_type === "PHONE_NUMBER");
  const phoneList = numbersRes.status === "fulfilled" ? numbersRes.value.value : null;
  let numberInAccount: "confirmed" | "mismatch" | "unknown" = "unknown";
  if (healthAccountId && healthAccountId !== wabaId) {
    numberInAccount = "mismatch";
  } else if (Array.isArray(phoneList?.data)) {
    if (phoneList.data.some((number) => number.id === phoneNumberId)) numberInAccount = "confirmed";
    else if (!phoneList.paging?.next && phoneList.data.every((number) => number.id)) numberInAccount = "mismatch";
  } else if (healthAccountId === wabaId) {
    numberInAccount = "confirmed";
  }

  const mode: "coexistence" | "dedicated" | "unknown" =
    phoneReadable && typeof phoneBase?.is_on_biz_app === "boolean"
      ? phoneBase.is_on_biz_app
        ? "coexistence"
        : "dedicated"
      : "unknown";
  const expectedType =
    context?.connectionType === "coexistence" || context?.connectionType === "dedicated"
      ? context.connectionType
      : null;
  const connectionTypeMismatch = Boolean(expectedType && mode !== "unknown" && expectedType !== mode);

  const businessId =
    typeof healthBusinessId === "string" && /^\d{5,25}$/.test(healthBusinessId) ? healthBusinessId : null;
  const wabaBusinessStatus =
    typeof waba.business_verification_status === "string"
      ? waba.business_verification_status.toLowerCase()
      : undefined;
  let businessSummary: BusinessSummary = wabaBusinessStatus
    ? { status: wabaBusinessStatus, source: "waba" }
    : {};
  if (businessId) {
    try {
      let business: { id?: string; name?: string; verification_status?: string };
      try {
        business = await metaGet<{ id?: string; name?: string; verification_status?: string }>(base, token, `/${businessId}`, {
          fields: "id,name,verification_status",
        });
      } catch {
        business = await metaGet<{ id?: string; name?: string; verification_status?: string }>(base, token, `/${businessId}`, {
          fields: "id,verification_status",
        });
      }
      if (business.id === businessId && typeof business.verification_status === "string") {
        businessSummary = {
          id: businessId,
          ...(business.name ? { name: business.name } : {}),
          status: business.verification_status.toLowerCase(),
          source: "business",
        };
      } else {
        businessSummary = {
          ...(wabaBusinessStatus ? { status: wabaBusinessStatus, source: "waba" as const } : {}),
          note: "Meta no devolvió la verificación del negocio; se usa el dato de la cuenta de WhatsApp.",
        };
      }
    } catch {
      businessSummary = {
        ...(wabaBusinessStatus ? { status: wabaBusinessStatus, source: "waba" as const } : {}),
        note: "Meta no permitió consultar la ficha del negocio; se usa el dato de la cuenta de WhatsApp.",
      };
    }
  }

  const businessHealthNotVerified = healthEntities.some(
    (entity) =>
      entity.entity_type === "BUSINESS" &&
      (entity.errors || []).some((error) => error.error_code === 141010)
  );
  if (!businessSummary.status && businessHealthNotVerified) {
    businessSummary = {
      status: "not_verified",
      source: "health",
      note: "La salud de envío reporta el error 141010: el negocio no ha pasado la verificación.",
    };
  }

  const ownerBusiness = businessInfo(waba.owner_business_info) || waba.owner_business;
  const onBehalfOfBusiness = businessInfo(waba.on_behalf_of_business_info);
  businessSummary = {
    ...(businessId ? { id: businessId } : {}),
    ...businessSummary,
    ...(ownerBusiness ? { ownerBusiness } : {}),
    ...(onBehalfOfBusiness ? { onBehalfOfBusiness } : {}),
  };

  const permissionEntries =
    permissionsRes.status === "fulfilled" && Array.isArray(permissionsRes.value?.data)
      ? permissionsRes.value.data
      : null;
  const debugData =
    debugRes.status === "fulfilled" && debugRes.value?.data && typeof debugRes.value.data === "object"
      ? debugRes.value.data
      : null;
  const debugScopes =
    debugData && typeof debugData.is_valid === "boolean" && Array.isArray(debugData.scopes)
      ? debugData.scopes.filter((scope): scope is string => typeof scope === "string" && scope.trim().length > 0)
      : [];
  const grantedSet = new Set<string>([
    ...(permissionEntries || [])
      .filter((entry) => String(entry?.status || "").toUpperCase() === "GRANTED")
      .map((entry) => String(entry?.permission || "").trim())
      .filter(Boolean),
    ...debugScopes,
  ]);
  const granted = [...grantedSet];
  const missingPermissions = REQUIRED_PERMISSIONS.filter((permission) => !grantedSet.has(permission));
  const hasPermissionSource = Boolean(permissionEntries || debugScopes.length);
  const permissionState: TokenSummary["permissionState"] = !hasPermissionSource
    ? "unknown"
    : missingPermissions.length
      ? "missing"
      : "ok";

  const tokenSummary: TokenSummary = {
    debug: "unknown",
    permissionState,
    granted,
    missing: [...missingPermissions],
  };
  if (meRes.status === "fulfilled" && (meRes.value.id || meRes.value.name)) {
    tokenSummary.owner = { id: meRes.value.id, name: meRes.value.name };
  }
  let tokenCheck: HealthCheck;
  if (debugData) {
    const isValid = debugData.is_valid === true;
    const isInvalid = debugData.is_valid === false;
    const expiresAtSec =
      typeof debugData.expires_at === "number" && Number.isFinite(debugData.expires_at)
        ? debugData.expires_at
        : null;
    const dataAccessSec =
      typeof debugData.data_access_expires_at === "number" && Number.isFinite(debugData.data_access_expires_at)
        ? debugData.data_access_expires_at
        : null;
    tokenSummary.debug = isValid ? "valid" : isInvalid ? "invalid" : "unknown";
    if (isValid || isInvalid) tokenSummary.is_valid = isValid;
    tokenSummary.functional = isValid || phoneReadable || wabaReadable || Boolean(permissionEntries);
    tokenSummary.expiresAt = isoFromSeconds(expiresAtSec);
    tokenSummary.dataAccessExpiresAt = isoFromSeconds(dataAccessSec);
    const accessNote =
      dataAccessSec && dataAccessSec > 0 ? `Acceso a datos vence el ${formatUtcSeconds(dataAccessSec)}.` : "";
    if (isInvalid) {
      tokenCheck = {
        id: "token_expiry",
        group: "token",
        label: "Caducidad del token",
        state: "blocked",
        detail: "Meta marca el token como no válido. Reconecta el número para generar uno nuevo.",
      };
    } else if (!isValid) {
      tokenCheck = {
        id: "token_expiry",
        group: "token",
        label: "Caducidad del token",
        state: "unknown",
        detail: "Meta no confirmó la validez ni la caducidad del token en debug_token.",
      };
    } else if (expiresAtSec === 0) {
      const dataExpired = Boolean(dataAccessSec && dataAccessSec > 0 && dataAccessSec * 1000 <= Date.now());
      tokenCheck = {
        id: "token_expiry",
        group: "token",
        label: "Caducidad del token",
        state: dataExpired ? "review" : "ok",
        detail: ["Permanente · no caduca según Meta.", accessNote].filter(Boolean).join(" "),
      };
    } else if (expiresAtSec && expiresAtSec > 0) {
      const remainingMs = expiresAtSec * 1000 - Date.now();
      const remainingDays = Math.ceil(remainingMs / 86400000);
      tokenCheck = {
        id: "token_expiry",
        group: "token",
        label: "Caducidad del token",
        state: remainingMs <= 0 ? "blocked" : "review",
        detail:
          remainingMs <= 0
            ? `Vencido el ${formatUtcSeconds(expiresAtSec)}. Reconecta el número para generar uno nuevo.`
            : [
                `Temporal · vence el ${formatUtcSeconds(expiresAtSec)} (en ${remainingDays} ${
                  remainingDays === 1 ? "día" : "días"
                }).`,
                accessNote,
                "Reemplázalo por una credencial permanente al reconectar.",
              ]
                .filter(Boolean)
                .join(" "),
      };
    } else {
      tokenCheck = {
        id: "token_expiry",
        group: "token",
        label: "Caducidad del token",
        state: "unknown",
        detail: "Meta no devolvió la fecha de caducidad del token.",
      };
    }
  } else {
    const debugErr = debugRes.status === "rejected" ? debugRes.reason : null;
    const debugStatus = debugErr instanceof MetaError ? debugErr.status : null;
    const tokenResponds = phoneReadable || wabaReadable || Boolean(permissionEntries);
    const tokenRejected =
      !tokenResponds &&
      (debugStatus === 401 ||
        (debugErr instanceof MetaError &&
          /token/i.test(debugErr.message) &&
          /(invalid|expired|session)/i.test(debugErr.message)));
    tokenSummary.functional = tokenResponds;
    if (tokenRejected) tokenSummary.debug = "invalid";
    const debugErrorText =
      debugErr instanceof MetaError
        ? [
            debugErr.code ? `código ${debugErr.code}` : "",
            debugErr.subcode ? `subcódigo ${debugErr.subcode}` : "",
            cleanMetaText(debugErr.message, 180) || "",
          ]
            .filter(Boolean)
            .join(" · ")
        : "";
    if (debugErr instanceof MetaError) {
      tokenSummary.debugError = {
        status: debugErr.status,
        ...(debugErr.code ? { code: debugErr.code } : {}),
        ...(debugErr.subcode ? { subcode: debugErr.subcode } : {}),
        ...(cleanMetaText(debugErr.message, 180)
          ? { message: cleanMetaText(debugErr.message, 180) }
          : {}),
      };
    }
    tokenSummary.note = tokenRejected
      ? "Meta rechazó el token. Reconecta el número para generar uno nuevo."
      : tokenResponds
        ? "Token funcional: responde a las consultas, pero Meta no permite leer su caducidad sin credenciales de la app dueña."
        : "Meta no permite consultar la caducidad de este tipo de credencial.";
    tokenCheck = {
      id: "token_expiry",
      group: "token",
      label: "Caducidad del token",
      state: tokenRejected ? "blocked" : tokenResponds ? "info" : debugStatus !== null ? "info" : "unknown",
      detail: tokenRejected
        ? "Meta rechazó el token. Reconecta el número para generar uno nuevo."
        : tokenResponds
          ? `Funciona para consultar número, cuenta y permisos. Permisos: ${
              granted.join(", ") || "sin lista"
            }. Caducidad: no legible con este token; debug_token respondió ${
              debugErrorText || "error sin detalle"
            }. Para leerla se necesita el token de la app dueña, no este token de WhatsApp.`
          : debugStatus !== null
            ? "Meta no permite consultar la caducidad con este tipo de credencial."
            : "No se pudo consultar la caducidad del token en Meta.",
    };
  }

  const permissionCheck: HealthCheck =
    permissionState === "ok"
      ? {
          id: "token_permissions",
          group: "token",
          label: "Permisos del token",
          state: "ok",
          detail: `Permisos concedidos: ${granted.join(", ")}.`,
        }
      : permissionState === "missing"
        ? {
            id: "token_permissions",
            group: "token",
            label: "Permisos del token",
            state: missingPermissions.includes("whatsapp_business_management") ? "blocked" : "review",
            detail: `Concedidos: ${granted.join(", ") || "ninguno"}. Falta: ${missingPermissions.join(", ")}.`,
          }
        : {
            id: "token_permissions",
            group: "token",
            label: "Permisos del token",
            state: "unknown",
            detail: "Meta no devolvió una lista de permisos con la que se pueda confirmar el acceso.",
          };

  const webhookOk =
    webhookRes.status === "fulfilled" &&
    webhookRes.value.id === phoneNumberId &&
    Boolean(webhookRes.value.webhook_configuration) &&
    typeof webhookRes.value.webhook_configuration === "object";
  const webhookConfig = webhookOk ? webhookRes.value.webhook_configuration ?? null : null;
  const subscriptionOk = subscriptionRes.status === "fulfilled" && Array.isArray(subscriptionRes.value?.data);
  const subscriptionEntries = subscriptionOk ? subscriptionRes.value.data || [] : [];
  const overrideCallbacks = subscriptionEntries
    .map((entry) => entry?.override_callback_uri)
    .filter((value): value is string => typeof value === "string" && value.trim().length > 0);
  const expectedWebhook = context?.expectedWebhookUrl || null;
  const matchingOverride = overrideCallbacks.find((value) => webhookMatches(expectedWebhook, value));
  const webhookLevels: Array<[NonNullable<WebhookSummary["source"]>, string | undefined]> = [
    ["phone_number", webhookConfig?.phone_number],
    ["subscription", matchingOverride || overrideCallbacks[0]],
    ["account", webhookConfig?.whatsapp_business_account],
    ["application", webhookConfig?.application],
  ];
  const chosenLevel = webhookLevels.find(([, value]) => typeof value === "string" && value.trim().length > 0);
  const webhookSource = chosenLevel ? chosenLevel[0] : null;
  const webhookValue = chosenLevel ? chosenLevel[1] : undefined;
  const configuredWebhookLevels = webhookLevels.filter(
    ([, value]) => typeof value === "string" && value.trim().length > 0
  );
  const matchingWebhookLevels = configuredWebhookLevels.filter(([, value]) =>
    webhookMatches(expectedWebhook, value)
  );
  const differentWebhookLevels = configuredWebhookLevels.filter(
    ([, value]) => !webhookMatches(expectedWebhook, value)
  );
  const webhookConflict = Boolean(
    expectedWebhook && matchingWebhookLevels.length && differentWebhookLevels.length
  );
  const webhookState: WebhookSummary["state"] =
    webhookValue && expectedWebhook
      ? webhookMatches(expectedWebhook, webhookValue)
        ? "match"
        : "different"
      : webhookValue
        ? "configured"
        : webhookOk || subscriptionOk
          ? "missing"
          : "unknown";
  const webhookNote =
    !webhookOk && !subscriptionOk
      ? "Meta no devolvió la configuración de webhook."
      : !webhookOk && subscriptionOk
        ? "No se pudo leer la configuración del número; se usó la suscripción de la cuenta."
        : undefined;
  const webhookSummary: WebhookSummary = {
    state: webhookState,
    source: webhookSource,
    levels: {
      phoneNumber: Boolean(webhookConfig?.phone_number),
      subscriptionOverride: overrideCallbacks.length > 0,
      account: Boolean(webhookConfig?.whatsapp_business_account),
      application: Boolean(webhookConfig?.application),
    },
    levelsDetail: webhookLevels.map(([source, value]) => ({
      source,
      configured: Boolean(value && value.trim().length > 0),
      ...(value ? { url: maskUrl(value) } : {}),
      ...(expectedWebhook
        ? { matchesExpected: Boolean(value && webhookMatches(expectedWebhook, value)) }
        : {}),
    })),
    ...(webhookConflict
      ? { conflicts: differentWebhookLevels.map(([source]) => WEBHOOK_SOURCE_LABELS[source]) }
      : {}),
    ...(webhookNote ? { note: webhookNote } : {}),
  };
  const expectedAppId = context?.expectedAppId || null;
  const expectedAppSubscribed = expectedAppId
    ? subscriptionEntries.some((entry) => entry?.id === expectedAppId)
    : undefined;
  const subscriptionSummary: SubscriptionSummary = subscriptionOk
    ? subscriptionEntries.length
      ? {
          state: "subscribed",
          appCount: subscriptionEntries.length,
          ...(expectedAppId ? { expectedAppSubscribed } : {}),
        }
      : { state: "none", appCount: 0, ...(expectedAppId ? { expectedAppSubscribed: false } : {}) }
    : { state: "unknown", appCount: 0, note: "Meta no devolvió las aplicaciones suscritas a la cuenta." };

  if (subscriptionOk) {
    subscriptionSummary.apps = subscriptionEntries.map((entry) => ({
      ...(entry?.id ? { id: entry.id } : {}),
      ...(entry?.whatsapp_business_api_data?.name
        ? { name: entry.whatsapp_business_api_data.name }
        : {}),
      ...(entry?.whatsapp_business_api_data?.link
        ? { link: entry.whatsapp_business_api_data.link }
        : {}),
      ...(entry?.override_callback_uri
        ? { overrideCallbackUrl: maskUrl(entry.override_callback_uri) }
        : {}),
    }));
  }

  let templatesSummary: TemplatesSummary;
  if (templatesRes.status === "fulfilled" && Array.isArray(templatesRes.value?.data)) {
    const rows = templatesRes.value.data;
    const partial = Boolean(templatesRes.value.paging?.next);
    const counts: Record<string, number> = {};
    for (const row of rows) {
      const status = String(row?.status || "UNKNOWN").toUpperCase();
      counts[status] = (counts[status] || 0) + 1;
    }
    const approvedRows = rows.filter((row) => String(row?.status || "").toUpperCase() === "APPROVED");
    const quality: Record<string, number> = {};
    for (const row of approvedRows) {
      const raw = row?.quality_score;
      const score = typeof raw === "string" ? raw : raw?.score;
      if (score) quality[score.toUpperCase()] = (quality[score.toUpperCase()] || 0) + 1;
    }
    const categories = [...new Set(approvedRows.map((row) => String(row?.category || "").trim()).filter(Boolean))];
    const languages = [...new Set(approvedRows.map((row) => String(row?.language || "").trim()).filter(Boolean))];
    const qualityOf = (row: (typeof rows)[number]) => {
      const raw = row?.quality_score;
      const score = typeof raw === "string" ? raw : raw?.score;
      return score ? score.toUpperCase() : undefined;
    };
    templatesSummary = {
      state: approvedRows.length ? "available" : partial ? "unknown" : "none",
      approved: approvedRows.length,
      partial,
      categories,
      languages,
      counts,
      quality,
      total: rows.length,
      approvedTemplates: approvedRows.slice(0, 20).map((row) => ({
        ...(row.name ? { name: row.name } : {}),
        ...(row.language ? { language: row.language } : {}),
        ...(row.category ? { category: row.category } : {}),
        ...(qualityOf(row) ? { quality: qualityOf(row) } : {}),
      })),
      rejectedTemplates: rows
        .filter((row) => String(row?.status || "").toUpperCase() === "REJECTED")
        .slice(0, 20)
        .map((row) => ({
          ...(row.name ? { name: row.name } : {}),
          ...(row.language ? { language: row.language } : {}),
          ...(row.rejected_reason ? { reason: row.rejected_reason } : {}),
        })),
      pendingTemplates: rows
        .filter((row) => ["PENDING", "IN_APPEAL"].includes(String(row?.status || "").toUpperCase()))
        .slice(0, 20)
        .map((row) => ({
          ...(row.name ? { name: row.name } : {}),
          ...(row.language ? { language: row.language } : {}),
          ...(row.category ? { category: row.category } : {}),
        })),
      ...(approvedRows.length
        ? {}
        : {
            note: partial
              ? "No apareció una plantilla aprobada en la primera página de Meta."
              : "Meta no devolvió plantillas aprobadas para la cuenta.",
          }),
    };
  } else {
    templatesSummary = {
      state: "unknown",
      approved: 0,
      partial: false,
      categories: [],
      languages: [],
      counts: {},
      quality: {},
      total: 0,
      approvedTemplates: [],
      rejectedTemplates: [],
      pendingTemplates: [],
      note: "No se pudieron consultar las plantillas de la cuenta.",
    };
  }

  const profileUnwrapped = profileFieldResult ? unwrapProfile(profileFieldResult.value) : null;
  const profileFields: string[] = [];
  if (profileUnwrapped) {
    const profileChecks: Array<[string, string, (value: unknown) => boolean]> = [
      ["about", "descripción corta", (value) => typeof value === "string" && value.trim().length > 0],
      ["address", "dirección", (value) => typeof value === "string" && value.trim().length > 0],
      ["description", "descripción", (value) => typeof value === "string" && value.trim().length > 0],
      ["email", "correo", (value) => typeof value === "string" && value.trim().length > 0],
      ["profile_picture_url", "foto", (value) => typeof value === "string" && value.trim().length > 0],
      ["vertical", "categoría", (value) => typeof value === "string" && value.trim().length > 0],
      [
        "websites",
        "sitios web",
        (value) => Array.isArray(value) && value.some((item) => typeof item === "string" && item.trim().length > 0),
      ],
    ];
    for (const [key, label, has] of profileChecks) {
      if (has(profileUnwrapped[key])) profileFields.push(label);
    }
  }
  const profileText = (key: string) => {
    const value = profileUnwrapped?.[key];
    return typeof value === "string" && value.trim() ? value.trim() : undefined;
  };
  const profileWebsites = Array.isArray(profileUnwrapped?.websites)
    ? profileUnwrapped.websites.filter(
        (item): item is string => typeof item === "string" && item.trim().length > 0
      )
    : [];
  const profileMissing = [
    ["descripción corta", profileText("about")],
    ["dirección", profileText("address")],
    ["descripción", profileText("description")],
    ["correo", profileText("email")],
    ["foto", profileText("profile_picture_url")],
    ["categoría", profileText("vertical")],
    ["sitios web", profileWebsites.length ? profileWebsites.join(", ") : undefined],
  ]
    .filter(([, value]) => !value)
    .map(([label]) => label as string);
  const profileSummary: ProfileSummary = profileUnwrapped
    ? {
        loaded: true,
        fields: profileFields,
        values: {
          ...(profileText("about") ? { about: profileText("about") } : {}),
          ...(profileText("address") ? { address: profileText("address") } : {}),
          ...(profileText("description") ? { description: profileText("description") } : {}),
          ...(profileText("email") ? { email: profileText("email") } : {}),
          ...(profileText("vertical") ? { vertical: profileText("vertical") } : {}),
          ...(profileWebsites.length ? { websites: profileWebsites } : {}),
          hasPhoto: Boolean(profileText("profile_picture_url")),
        },
        missing: profileMissing,
        ...(profileFields.length ? {} : { note: "Meta no devolvió datos cargados en el perfil." }),
      }
    : { loaded: false, fields: [], note: "No se pudo consultar el perfil del negocio." };

  const accountReview =
    typeof waba.account_review_status === "string" ? waba.account_review_status.toUpperCase() : "";
  const marketingStatus =
    typeof waba.marketing_messages_onboarding_status === "string"
      ? waba.marketing_messages_onboarding_status.toUpperCase()
      : "";

  const diagnosis: HealthResult["diagnosis"] = {
    payment: paymentBlocked ? "blocked" : fundingReadable ? (hasFunding ? "associated" : "missing") : "unknown",
    numberInAccount,
    mode,
    connectionTypeMismatch,
    ...(waba.account_review_status ? { accountReviewStatus: waba.account_review_status } : {}),
    ...(businessSummary.status ? { businessVerificationStatus: businessSummary.status } : {}),
    ...(waba.marketing_messages_onboarding_status
      ? { marketingOnboardingStatus: waba.marketing_messages_onboarding_status }
      : {}),
  };

  const checks: HealthCheck[] = [];

  if (!phoneReadable) {
    checks.push({
      id: "phone_access",
      group: "connection",
      label: "Acceso del token al número",
      state: "review",
      detail: phone.error || "Meta no devolvió el número solicitado.",
    });
  }

  const phoneStatus = typeof phone.status === "string" ? phone.status.toUpperCase() : "";
  checks.push({
    id: "phone_status",
    group: "connection",
    label: "Estado del número",
    state:
      phoneStatus === "CONNECTED"
        ? "ok"
        : BLOCKED_PHONE_STATUSES.includes(phoneStatus)
          ? "blocked"
          : phoneStatus
            ? "review"
            : "unknown",
    detail: phoneStatus
      ? [
          phone.display_phone_number || phoneNumberId,
          phone.verified_name || "",
          `Phone Number ID ${phoneNumberId}`,
          `estado ${phoneStatus}`,
          phone.last_onboarded_time ? `onboarding ${phone.last_onboarded_time}` : "",
          BLOCKED_PHONE_STATUSES.includes(phoneStatus) ? "Revisa el número en WhatsApp Manager." : "",
        ]
          .filter(Boolean)
          .join(" · ")
      : `Meta no devolvió el estado del número. Phone Number ID ${phoneNumberId}.`,
  });

  const nameStatus = typeof phone.name_status === "string" ? phone.name_status.toUpperCase() : "";
  const newNameStatus = typeof phone.new_name_status === "string" ? phone.new_name_status.toUpperCase() : "";
  if (nameStatus || (newNameStatus && newNameStatus !== "NONE")) {
    const parts: string[] = [
      `Nombre actual: ${phone.verified_name || "sin nombre devuelto por Meta"} · estado ${nameStatus || "sin dato"}.`,
    ];
    let nameState: HealthCheckState = "info";
    if (nameStatus) {
      if (["APPROVED", "AVAILABLE_WITHOUT_REVIEW"].includes(nameStatus)) {
        nameState = "ok";
        parts.push(
          nameStatus === "APPROVED"
            ? "Meta lo marca aprobado."
            : "Meta lo marca disponible sin revisión."
        );
      } else if (nameStatus === "DECLINED") {
        nameState = "review";
        parts.push("Meta rechazó el nombre. Revísalo en WhatsApp Manager.");
      } else if (nameStatus === "EXPIRED") {
        nameState = "review";
        parts.push("El certificado del nombre venció. Renuévalo en WhatsApp Manager.");
      } else {
        parts.push(`Estado del nombre: ${nameStatus}.`);
      }
    }
    if (newNameStatus && newNameStatus !== "NONE") {
      const newName =
        typeof phone.new_display_name === "string" && phone.new_display_name.trim()
          ? `${phone.new_display_name.trim()} · `
          : "";
      parts.push(`Nombre nuevo en revisión: ${newName}${newNameStatus}.`);
      if (["DECLINED", "EXPIRED"].includes(newNameStatus)) nameState = "review";
    }
    const phoneHealthInfo = (phoneEntity?.additional_info || []).join(" ");
    if (/nombre para mostrar aún no está aprobado/i.test(phoneHealthInfo)) {
      parts.push(
        "Ojo: la salud de envío dice que el nombre aún no está aprobado y por eso limita el nivel. Hay contradicción entre name_status y health_status."
      );
      if (nameState === "ok") nameState = "review";
    }
    checks.push({
      id: "phone_name",
      group: "connection",
      label: "Nombre para mostrar",
      state: nameState,
      detail: parts.join(" "),
    });
  }

  const quality = typeof phone.quality_rating === "string" ? phone.quality_rating.toUpperCase() : "";
  if (quality || phoneReadable) {
    checks.push({
      id: "phone_quality",
      group: "connection",
      label: "Calidad del número",
      state: quality === "GREEN" ? "ok" : ["YELLOW", "RED"].includes(quality) ? "review" : quality ? "info" : "unknown",
      detail: quality
        ? `${phone.display_phone_number || phoneNumberId} · calidad ${quality}${
            quality === "YELLOW"
              ? ". Revisa la calidad en WhatsApp Manager."
              : quality === "RED"
                ? ". Reduce el envío hasta recuperarla."
                : "."
          }`
        : "Meta no devolvió la calidad del número.",
    });
  }

  const codeStatus =
    typeof phone.code_verification_status === "string" ? phone.code_verification_status.toUpperCase() : "";
  if (codeStatus && codeStatus !== "VERIFIED") {
    checks.push({
      id: "phone_code_verification",
      group: "connection",
      label: "Verificación del número",
      state:
        codeStatus === "VERIFIED"
          ? "ok"
          : ["NOT_VERIFIED", "UNVERIFIED", "EXPIRED"].includes(codeStatus)
            ? "review"
            : codeStatus
              ? "info"
              : "unknown",
      detail:
        codeStatus === "VERIFIED"
          ? "Meta informa que el número está verificado."
          : codeStatus === "EXPIRED"
            ? "La verificación del número venció según Meta. Vuelve a verificarlo en WhatsApp Manager."
            : ["NOT_VERIFIED", "UNVERIFIED"].includes(codeStatus)
              ? "Meta informa que el número está sin verificar. Completa la verificación en WhatsApp Manager."
              : codeStatus
                ? `Estado de verificación: ${codeStatus}.`
                : "Meta no devolvió el estado de verificación del número.",
    });
  }

  const platform = typeof phone.platform_type === "string" ? phone.platform_type.toUpperCase() : "";
  const accountMode = typeof phone.account_mode === "string" ? phone.account_mode.toUpperCase() : "";
  const capacityTier =
    phone.whatsapp_business_manager_messaging_limit ||
    phone.messaging_limit_tier ||
    (typeof waba.whatsapp_business_manager_messaging_limit === "string"
      ? waba.whatsapp_business_manager_messaging_limit
      : undefined);
  const throughput = typeof phone.throughput?.level === "string" ? phone.throughput.level : undefined;
  const automation =
    phone.conversational_automation && typeof phone.conversational_automation === "object"
      ? (phone.conversational_automation as Record<string, unknown>)
      : null;
  const automationCommands = Array.isArray(automation?.commands) ? automation.commands.length : undefined;
  const numberDataParts = [
    mode === "coexistence" ? "Tipo: coexistencia" : mode === "dedicated" ? "Tipo: dedicado" : "Tipo: Meta no devolvió is_on_biz_app",
    platform ? `Plataforma: ${platform}` : "",
    accountMode ? `Modo: ${accountMode}` : "",
    codeStatus ? `Código: ${codeStatus}` : "",
    phone.search_visibility ? `Visibilidad en búsqueda: ${phone.search_visibility}` : "",
    phone.username ? `Username: ${phone.username}` : "",
    phone.country_dial_code || phone.country_code
      ? `País: ${[phone.country_code, phone.country_dial_code].filter(Boolean).join(" ")}`
      : "",
    typeof phone.is_official_business_account === "boolean"
      ? `Cuenta oficial: ${phone.is_official_business_account ? "sí" : "no"}`
      : "",
    typeof phone.is_pin_enabled === "boolean" ? `PIN: ${phone.is_pin_enabled ? "activo" : "inactivo"}` : "",
    capacityTier ? `Límite de mensajería: ${capacityTier}` : "",
    throughput ? `Throughput: ${throughput}` : "",
    phone.host_platform ? `Host: ${phone.host_platform}` : "",
    phone.unified_cert_status ? `Certificado: ${phone.unified_cert_status}` : "",
    typeof phone.certificate_present === "boolean"
      ? `Certificado presente: ${phone.certificate_present ? "sí" : "no"}`
      : "",
    automationCommands !== undefined ? `Comandos conversacionales: ${automationCommands}` : "",
    automation?.enable_welcome_message !== undefined
      ? `Mensaje de bienvenida: ${automation.enable_welcome_message ? "activo" : "inactivo"}`
      : "",
    connectionTypeMismatch
      ? `No coincide con el tipo registrado en Coexis (${
          context?.connectionType === "coexistence" ? "coexistencia" : "dedicado"
        })`
      : "",
    platform && platform !== "CLOUD_API" ? "La plataforma no es Cloud API" : "",
    accountMode === "SANDBOX" ? "La cuenta está en modo SANDBOX" : "",
  ].filter(Boolean);
  checks.push({
    id: "connection_type",
    group: "connection",
    label: "Datos del número y tipo de conexión",
    state:
      connectionTypeMismatch || (platform && platform !== "CLOUD_API") || accountMode === "SANDBOX"
        ? "review"
        : "info",
    detail: `${numberDataParts.join(" · ")}.`,
  });

  const firstSubscribedApp = subscriptionSummary.apps?.[0];
  if (firstSubscribedApp?.id || firstSubscribedApp?.name) {
    tokenSummary.subscribedApp = {
      ...(firstSubscribedApp.id ? { id: firstSubscribedApp.id } : {}),
      ...(firstSubscribedApp.name ? { name: firstSubscribedApp.name } : {}),
    };
  }
  const tokenOwnerText = tokenSummary.owner
    ? `Dueño según /me: ${[tokenSummary.owner.name, tokenSummary.owner.id ? `ID ${tokenSummary.owner.id}` : ""]
        .filter(Boolean)
        .join(" · ")}.`
    : "";
  const tokenAppText = tokenSummary.subscribedApp
    ? `App suscrita a la WABA: ${[
        tokenSummary.subscribedApp.name,
        tokenSummary.subscribedApp.id ? `ID ${tokenSummary.subscribedApp.id}` : "",
      ]
        .filter(Boolean)
        .join(" · ")}.`
    : "";
  if (tokenOwnerText || tokenAppText) {
    tokenCheck = {
      ...tokenCheck,
      detail: [tokenCheck.detail, tokenOwnerText, tokenAppText].filter(Boolean).join(" "),
    };
  }
  checks.push(permissionCheck, tokenCheck);

  const expectedWebhookText = expectedWebhook
    ? `Coexis espera: ${maskUrl(expectedWebhook)}. `
    : "";
  const webhookLevelsText = webhookLevels
    .map(([source, value]) => `${WEBHOOK_SOURCE_LABELS[source]}: ${value ? maskUrl(value) : "sin configurar"}`)
    .join(" · ");
  const subscribedAppsText = (subscriptionSummary.apps || [])
    .map((app) =>
      [
        app.name || "App sin nombre devuelto",
        app.id ? `ID ${app.id}` : "",
        app.link || "",
        app.overrideCallbackUrl ? `override ${app.overrideCallbackUrl}` : "sin override",
      ]
        .filter(Boolean)
        .join(" · ")
    )
    .join(" | ");
  const webhookCheck: HealthCheck =
    webhookState === "match"
      ? {
          id: "webhook_url",
          group: "webhook",
          label: "URL del webhook según Meta",
          state: webhookConflict ? "review" : "ok",
          detail: webhookConflict
            ? `${expectedWebhookText}Hay conflicto entre niveles. ${webhookLevelsText}. El nivel que manda para mensajes es el override de la suscripción; los demás pueden desviar eventos de cuenta o plantillas.`
            : `${expectedWebhookText}Coincide con Coexis. ${webhookLevelsText}.`,
        }
      : webhookState === "different"
        ? {
            id: "webhook_url",
            group: "webhook",
            label: "URL del webhook según Meta",
            state: "review",
            detail: `${expectedWebhookText}No coincide con la URL guardada en Coexis. ${webhookLevelsText}.`,
          }
        : webhookState === "configured"
          ? {
              id: "webhook_url",
              group: "webhook",
              label: "URL del webhook según Meta",
              state: "info",
              detail: `No hay URL guardada en Coexis para comparar. ${webhookLevelsText}.`,
            }
          : webhookState === "missing"
            ? {
                id: "webhook_url",
                group: "webhook",
                label: "URL del webhook según Meta",
                state: "review",
                detail: `Ningún nivel tiene URL. ${webhookLevelsText}. Los mensajes no llegarían a tu panel.`,
              }
            : {
                id: "webhook_url",
                group: "webhook",
                label: "URL del webhook según Meta",
                state: "unknown",
                detail: "No se pudo consultar la configuración de webhook en Meta.",
              };
  checks.push(webhookCheck, {
    id: "subscribed_app",
    group: "webhook",
    label: "Aplicación suscrita a la cuenta",
    state:
      subscriptionSummary.state === "subscribed"
        ? expectedAppId && !expectedAppSubscribed
          ? "review"
          : "ok"
        : subscriptionSummary.state === "none"
          ? "review"
          : "unknown",
    detail:
      subscriptionSummary.state === "subscribed"
        ? expectedAppId && !expectedAppSubscribed
          ? `Suscritas: ${subscribedAppsText || "sin detalle"}. No está la app esperada ${expectedAppId}.`
          : subscribedAppsText || `Meta confirma ${subscriptionSummary.appCount} aplicaciones suscritas.`
        : subscriptionSummary.state === "none"
          ? "No hay aplicaciones suscritas a la cuenta; los mensajes no llegarían al webhook."
          : "Meta no devolvió las aplicaciones suscritas a la cuenta.",
  });

  const wabaStatus = typeof waba.status === "string" ? waba.status.toUpperCase() : "";
  if (wabaStatus) {
    checks.push({
      id: "waba_status",
      group: "account",
      label: "Estado de la cuenta de WhatsApp",
      state: ["DISABLED", "BANNED", "RESTRICTED"].includes(wabaStatus)
        ? "blocked"
        : ["ACTIVE", "APPROVED"].includes(wabaStatus)
          ? "ok"
          : wabaStatus
            ? "review"
            : "unknown",
      detail: `${waba.name || "Cuenta sin nombre"} · ID ${wabaId} · estado ${wabaStatus}.`,
    });
  }

  const accountDataParts = [
    waba.name ? `Cuenta: ${waba.name}` : "",
    `WABA ID ${wabaId}`,
    waba.currency ? `Moneda: ${waba.currency}` : "",
    waba.timezone_id ? `Zona horaria ID: ${waba.timezone_id}` : "",
    waba.country ? `País: ${waba.country}` : "",
    waba.ownership_type ? `Propiedad: ${waba.ownership_type}` : "",
    waba.message_template_namespace ? `Namespace: ${waba.message_template_namespace}` : "",
    typeof waba.is_enabled_for_insights === "boolean"
      ? `Insights: ${waba.is_enabled_for_insights ? "activos" : "inactivos"}`
      : "",
    businessInfoText("Negocio propietario", businessSummary.ownerBusiness),
    businessInfoText("En nombre de", businessSummary.onBehalfOfBusiness),
    businessSummary.id ? `Business ID salud: ${businessSummary.id}` : "",
    businessSummary.name ? `Negocio salud: ${businessSummary.name}` : "",
  ].filter(Boolean);
  checks.push({
    id: "account_data",
    group: "account",
    label: "Datos de la cuenta de WhatsApp",
    state: wabaReadable ? "info" : "unknown",
    detail: wabaReadable
      ? `${accountDataParts.join(" · ")}.`
      : "Meta no devolvió los datos de la cuenta de WhatsApp.",
  });

  const businessLabel = businessSummary.status
    ? BUSINESS_VERIFICATION_LABELS[businessSummary.status] || businessSummary.status
    : "";
  checks.push({
    id: "business_verification",
    group: "account",
    label: "Verificación del negocio",
    state:
      businessSummary.status === "verified"
        ? "ok"
        : ["not_verified", "pending", "pending_need_more_info", "rejected", "revoked", "expired"].includes(
              businessSummary.status || ""
            )
          ? "review"
          : "unknown",
    detail: [
      businessSummary.status === "verified"
        ? "Negocio verificado según Meta."
        : businessSummary.status
          ? `Negocio ${businessLabel}${
              businessSummary.source === "health" ? " según la salud de envío, error 141010" : ""
            }. Esto limita el envío hasta completar la verificación.`
          : "Meta no devolvió verificación en la cuenta ni en la ficha del negocio, y la salud de envío no reportó el error 141010.",
      businessSummary.name || businessSummary.id
        ? `Negocio: ${[businessSummary.name, businessSummary.id ? `ID ${businessSummary.id}` : ""]
            .filter(Boolean)
            .join(" · ")}.`
        : "",
      businessInfoText("Propietario de la WABA", businessSummary.ownerBusiness)
        ? `${businessInfoText("Propietario de la WABA", businessSummary.ownerBusiness)}.`
        : "",
      businessInfoText("En nombre de", businessSummary.onBehalfOfBusiness)
        ? `${businessInfoText("En nombre de", businessSummary.onBehalfOfBusiness)}.`
        : "",
    ]
      .filter(Boolean)
      .join(" "),
  });

  if (accountReview || wabaReadable) {
    checks.push({
      id: "account_review",
      group: "account",
      label: "Revisión de la cuenta de WhatsApp",
      state:
        accountReview === "APPROVED"
          ? "ok"
          : accountReview === "REJECTED"
            ? "blocked"
            : accountReview === "PENDING"
              ? "review"
              : accountReview
                ? "info"
                : "unknown",
      detail:
        accountReview === "APPROVED"
          ? `${waba.name || "Cuenta"} · ID ${wabaId} · revisión APPROVED.`
          : accountReview === "REJECTED"
            ? "Meta rechazó la revisión de la cuenta. Revísala en WhatsApp Manager."
            : accountReview === "PENDING"
              ? "La cuenta está en revisión según Meta."
              : accountReview
                ? `Meta informa el estado de revisión ${accountReview}.`
                : "Meta no devolvió el estado de revisión de la cuenta.",
    });
  }

  checks.push({
    id: "payment_method",
    group: "account",
    label: "Método de pago de la cuenta",
    state: paymentBlocked ? "blocked" : fundingReadable ? (hasFunding ? "ok" : "review") : "unknown",
    detail: [
      paymentBlocked
        ? "Meta reporta un error con el método de pago (#141006). Agrega o corrige el método de pago de la cuenta."
        : fundingReadable
          ? hasFunding
            ? "Meta confirma un método de pago asociado a la cuenta. La validez real se confirma en la salud de envío."
            : "Meta no devolvió un método de pago asociado. Revisa la facturación antes de enviar mensajes pagos."
          : "Meta no permitió confirmar el método de pago de la cuenta.",
      fundingId ? `primary_funding_id: ${String(fundingId)}.` : "primary_funding_id: sin dato.",
      "Meta no expone tarjeta ni detalle de facturación con este token.",
    ].join(" "),
  });

  if (marketingStatus) {
    checks.push({
      id: "marketing_onboarding",
      group: "account",
      label: "Mensajes de marketing",
      state: marketingStatus === "ELIGIBLE" ? "ok" : "review",
      detail:
        marketingStatus === "ELIGIBLE"
          ? "Meta confirma que la cuenta está habilitada para mensajes de marketing."
          : marketingStatus === "PENDING_VALID_PAYMENT_METHOD"
            ? "Meta indica que los mensajes de marketing están pendientes de un método de pago válido."
            : marketingStatus === "NOT_ELIGIBLE"
              ? "Meta indica que la cuenta no está habilitada para mensajes de marketing."
              : `Meta informa el estado de marketing ${marketingStatus}.`,
    });
  }

  checks.push({
    id: "number_in_account",
    group: "account",
    label: "Número dentro de la cuenta",
    state: numberInAccount === "confirmed" ? "ok" : numberInAccount === "mismatch" ? "blocked" : "unknown",
    detail:
      numberInAccount === "confirmed"
        ? `${phone.display_phone_number || phoneNumberId} pertenece a ${waba.name || "la cuenta"} · WABA ${wabaId}.`
        : numberInAccount === "mismatch"
          ? `${phone.display_phone_number || phoneNumberId} no figura en ${waba.name || "la cuenta"} · WABA ${wabaId}. Revisa los identificadores.`
          : "Meta no permitió confirmar que el número pertenezca a esta cuenta.",
  });

  if (phoneList && Array.isArray(phoneList.data)) {
    const total = phoneList.data.length;
    const sample = phoneList.data
      .slice(0, 5)
      .map((number) =>
        [
          typeof number.display_phone_number === "string" ? number.display_phone_number : "",
          typeof number.verified_name === "string" ? number.verified_name : "",
          typeof number.id === "string" ? `ID ${number.id}` : "",
          typeof number.status === "string" ? number.status : "",
          typeof number.quality_rating === "string" ? `calidad ${number.quality_rating}` : "",
          typeof number.name_status === "string" ? `nombre ${number.name_status}` : "",
          typeof number.platform_type === "string" ? number.platform_type : "",
          typeof number.account_mode === "string" ? number.account_mode : "",
        ]
          .filter(Boolean)
          .join(" · ")
      )
      .filter(Boolean);
    checks.push({
      id: "account_phone_numbers",
      group: "account",
      label: "Números en la cuenta",
      state: "info",
      detail: `Meta devolvió ${total}${phoneList.paging?.next ? " o más" : ""} ${
        total === 1 && !phoneList.paging?.next ? "número" : "números"
      } en la cuenta${sample.length ? ` · ${sample.join(" | ")}` : ""}.`,
    });
  }

  const templateCountsText = templatesSummary.counts
    ? Object.entries(templatesSummary.counts)
        .map(([status, count]) => `${status} ${count}`)
        .join(", ")
    : "";
  const templateQualityText = templatesSummary.quality
    ? Object.entries(templatesSummary.quality)
        .map(([score, count]) => `calidad ${score} ${count}`)
        .join(", ")
    : "";
  const approvedTemplateText = (templatesSummary.approvedTemplates || [])
    .slice(0, 8)
    .map((template) =>
      [template.name, template.language, template.category, template.quality ? `calidad ${template.quality}` : ""]
        .filter(Boolean)
        .join(" · ")
    )
    .filter(Boolean)
    .join(" | ");
  const rejectedTemplateText = (templatesSummary.rejectedTemplates || [])
    .slice(0, 5)
    .map((template) =>
      [template.name, template.language, template.reason ? `motivo ${template.reason}` : ""]
        .filter(Boolean)
        .join(" · ")
    )
    .filter(Boolean)
    .join(" | ");
  const pendingTemplateText = (templatesSummary.pendingTemplates || [])
    .slice(0, 5)
    .map((template) => [template.name, template.language, template.category].filter(Boolean).join(" · "))
    .filter(Boolean)
    .join(" | ");
  checks.push({
    id: "templates",
    group: "account",
    label: "Plantillas de mensajes",
    state: templatesSummary.state === "available" ? "ok" : templatesSummary.state === "none" ? "review" : "unknown",
    detail:
      templatesSummary.state === "available"
        ? `${templatesSummary.approved}${templatesSummary.partial ? " o más" : ""} ${
            templatesSummary.approved === 1 && !templatesSummary.partial
              ? "plantilla aprobada"
              : "plantillas aprobadas"
          }${templateCountsText ? ` · ${templateCountsText}` : ""}${
            templateQualityText ? ` · ${templateQualityText}` : ""
          }${templatesSummary.categories.length ? ` · ${templatesSummary.categories.join(", ")}` : ""}${
            templatesSummary.languages.length ? ` · ${templatesSummary.languages.join(", ")}` : ""
          }.${approvedTemplateText ? ` Aprobadas: ${approvedTemplateText}.` : ""}${
            rejectedTemplateText ? ` Rechazadas: ${rejectedTemplateText}.` : ""
          }${pendingTemplateText ? ` En revisión: ${pendingTemplateText}.` : ""}`
        : templatesSummary.state === "none"
          ? `${
              templateCountsText
                ? `Sin aprobadas. Conteo total: ${templateCountsText}.`
                : "Meta devolvió 0 plantillas en total para esta cuenta."
            } Puedes recibir mensajes, pero no iniciar conversaciones con plantilla.${
              rejectedTemplateText ? ` Rechazadas: ${rejectedTemplateText}.` : ""
            }${pendingTemplateText ? ` En revisión: ${pendingTemplateText}.` : ""}`
          : templatesSummary.note || "No se pudieron consultar las plantillas de la cuenta.",
  });

  const profileValues = profileSummary.values || {};
  const profileParts = [
    profileValues.about ? `Info: ${profileValues.about}` : "",
    profileValues.description ? `Descripción: ${profileValues.description}` : "",
    profileValues.address ? `Dirección: ${profileValues.address}` : "",
    profileValues.email ? `Correo: ${profileValues.email}` : "",
    profileValues.websites?.length ? `Web: ${profileValues.websites.join(", ")}` : "",
    profileValues.vertical ? `Categoría: ${profileValues.vertical}` : "",
    profileSummary.loaded ? `Foto: ${profileValues.hasPhoto ? "sí" : "no"}` : "",
    profileSummary.missing?.length ? `Faltan: ${profileSummary.missing.join(", ")}` : "",
  ].filter(Boolean);
  checks.push({
    id: "profile",
    group: "account",
    label: "Perfil de empresa",
    state: !profileSummary.loaded ? "unknown" : profileSummary.fields.length ? "info" : "review",
    detail: !profileSummary.loaded
      ? profileSummary.note || "No se pudo consultar el perfil del negocio."
      : profileParts.length
        ? `${profileParts.join(" · ")}.`
        : "Meta no devolvió datos cargados en el perfil.",
  });

  if (true) {
    checks.push({
      id: "blocked_users",
    group: "account",
    label: "Contactos bloqueados",
    state: blockedSummary.state === "available" ? "info" : "unknown",
    detail:
      blockedSummary.state === "available"
        ? `Meta devolvió ${blockedSummary.count} ${
            blockedSummary.count === 1 ? "contacto bloqueado" : "contactos bloqueados"
          }.`
        : blockedSummary.note || "No se pudieron consultar los contactos bloqueados.",
    });
  }

  if (activitiesRes.status === "fulfilled" && Array.isArray(activitiesRes.value.data)) {
    const activityText = activitiesRes.value.data
      .slice(0, 5)
      .map((activity) =>
        [activity.event_type, activity.category, activity.timestamp ? String(activity.timestamp) : ""]
          .filter(Boolean)
          .join(" · ")
      )
      .filter(Boolean)
      .join(" | ");
    checks.push({
      id: "waba_activities",
      group: "account",
      label: "Actividad reciente de la cuenta",
      state: "info",
      detail: activityText
        ? `Últimos eventos: ${activityText}.`
        : "Meta no devolvió eventos recientes de la cuenta.",
    });
  }

  const canSend = typeof sendingHealth?.can_send_message === "string" ? sendingHealth.can_send_message : "";
  checks.push({
    id: "sending_health",
    group: "health",
    label: "Salud de envío según Meta",
    state:
      canSend === "AVAILABLE"
        ? "ok"
        : canSend === "LIMITED"
          ? "review"
          : canSend === "BLOCKED"
            ? "blocked"
            : "unknown",
    detail:
      canSend === "AVAILABLE"
        ? "Meta informa que el número puede enviar mensajes."
        : canSend === "LIMITED"
          ? "Meta limita el envío. Revisa las entidades de salud para más detalle."
          : canSend === "BLOCKED"
            ? paymentBlocked
              ? "Bloqueado para conversaciones iniciadas por el negocio por un error con el método de pago (#141006)."
              : "Bloqueado para enviar según Meta. Revisa las entidades de salud para más detalle."
            : "Meta no devolvió el estado de salud del número.",
  });

  const wabaCanSend =
    typeof wabaSendingHealth?.can_send_message === "string" ? wabaSendingHealth.can_send_message : "";
  if (wabaCanSend || wabaReadable) {
    checks.push({
      id: "account_sending_health",
      group: "health",
      label: "Salud de envío de la cuenta",
      state:
        wabaCanSend === "AVAILABLE"
          ? "ok"
          : wabaCanSend === "LIMITED"
            ? "review"
            : wabaCanSend === "BLOCKED"
              ? "blocked"
              : "unknown",
      detail:
        wabaCanSend === "AVAILABLE"
          ? "Meta informa que la cuenta puede enviar mensajes."
          : wabaCanSend === "LIMITED"
            ? "Meta limita el envío a nivel de cuenta."
            : wabaCanSend === "BLOCKED"
              ? paymentBlocked
                ? "Cuenta bloqueada para conversaciones iniciadas por el negocio por un error con el método de pago (#141006)."
                : "Cuenta bloqueada para enviar según Meta."
              : "Meta no devolvió la salud de envío de la cuenta.",
    });
  }

  for (const entity of healthEntities.slice(0, 6)) {
    const entityType = typeof entity.entity_type === "string" ? entity.entity_type.toUpperCase() : "";
    const label = HEALTH_ENTITY_LABELS[entityType];
    if (!label) continue;
    const entityState = typeof entity.can_send_message === "string" ? entity.can_send_message.toUpperCase() : "";
    if (
      entityState === "AVAILABLE" &&
      !(entity.errors || []).length &&
      !(entity.additional_info || []).length &&
      entityType !== "APP"
    ) {
      continue;
    }
    const parts: string[] = [];
    if (typeof entity.id === "string" && entity.id) {
      parts.push(`ID ${entity.id}`);
    }
    if (entityState) parts.push(HEALTH_STATE_LABELS[entityState] || entityState);
    for (const error of entity.errors || []) {
      const code = typeof error.error_code === "number" ? `#${error.error_code}` : "";
      const description = error.description || "";
      const solution = error.solution || "";
      const text = [code, description, solution ? `Solución: ${solution}` : ""].filter(Boolean).join(" · ");
      if (text) parts.push(text);
    }
    for (const info of entity.additional_info || []) parts.push(info);
    checks.push({
      id: `health_${entityType.toLowerCase()}`,
      group: "health",
      label: `Salud · ${label}`,
      state:
        entityState === "AVAILABLE"
          ? "ok"
          : entityState === "BLOCKED"
            ? "blocked"
            : entityState === "LIMITED"
              ? "review"
              : entityState
                ? "info"
                : "unknown",
      detail: parts.filter(Boolean).join(" · ") || "Meta no dio más detalle de esta entidad.",
    });
  }

  const phoneEntityId = typeof phoneEntity?.id === "string" ? phoneEntity.id : null;
  if (phoneEntityId && phoneEntityId !== phoneNumberId) {
    checks.push({
      id: "health_phone_mismatch",
      group: "health",
      label: "Número asociado a la salud",
      state: "blocked",
      detail: `Meta asocia la salud al número ${phoneEntityId}, distinto del consultado.`,
    });
  }
  if (healthAccountId && healthAccountId !== wabaId) {
    checks.push({
      id: "health_account_mismatch",
      group: "health",
      label: "Cuenta asociada al número",
      state: "blocked",
      detail: `Meta asocia el número a la cuenta ${healthAccountId}, distinta de la cuenta de esta conexión.`,
    });
  }

  for (const check of checks) {
    check.source =
      check.state === "unknown"
        ? "unknown"
        : check.id === "payment_method" && !paymentBlocked
          ? "inferred"
          : "meta";
  }

  const overall = computeOverall(checks);
  const fieldProvenance: FieldProvenance = {
    phone: {
      degraded: Boolean(phoneFieldResult?.degraded),
      ...(phoneFieldResult ? { fieldsUsed: phoneFieldResult.fieldsUsed } : {}),
    },
    waba: {
      degraded: Boolean(wabaFieldResult?.degraded),
      ...(wabaFieldResult ? { fieldsUsed: wabaFieldResult.fieldsUsed } : {}),
    },
    profile: {
      degraded: Boolean(profileFieldResult?.degraded),
      ...(profileFieldResult ? { fieldsUsed: profileFieldResult.fieldsUsed } : {}),
    },
  };

  return {
    phone: { ...phone, health_status: sendingHealth },
    waba: { ...waba, health_status: wabaSendingHealth },
    profile,
    blocked,
    diagnosis,
    checks,
    token: tokenSummary,
    webhook: webhookSummary,
    subscription: subscriptionSummary,
    business: businessSummary,
    templatesSummary,
    profileSummary,
    blockedSummary,
    fieldProvenance,
    overall,
    checkedAt: overall.checkedAt,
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

function assertUnixSeconds(value: number, label: string) {
  if (!Number.isFinite(value) || value <= 0) throw new Error(`${label} debe ser un timestamp Unix válido`);
  return Math.floor(value);
}

// Campo heredado. Se mantiene por compatibilidad; para datos actuales usa
// getAnalytics, getPricingAnalytics y getTemplateAnalytics.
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
    `conversation_analytics.start(${assertUnixSeconds(opts.start, "start")})`,
    `end(${assertUnixSeconds(opts.end, "end")})`,
    `granularity(${granularity})`,
    `phone_numbers(${phones})`,
    'dimensions(["CONVERSATION_CATEGORY"])',
  ].join(".");
  return metaGet<ConversationAnalytics>(base, token, `/${wabaId}`, { fields });
}

export async function getAnalytics(
  base: string,
  token: string,
  wabaId: string,
  opts: {
    start: number;
    end: number;
    granularity?: "HALF_HOUR" | "DAY" | "MONTH";
    phoneNumbers?: string[];
  }
) {
  const parts = [
    `analytics.start(${assertUnixSeconds(opts.start, "start")})`,
    `end(${assertUnixSeconds(opts.end, "end")})`,
    `granularity(${opts.granularity || "DAY"})`,
  ];
  if (opts.phoneNumbers?.length) parts.push(`phone_numbers(${JSON.stringify(opts.phoneNumbers)})`);
  return metaGet<Record<string, unknown>>(base, token, `/${wabaId}`, { fields: parts.join(".") });
}

export async function getPricingAnalytics(
  base: string,
  token: string,
  wabaId: string,
  opts: {
    start: number;
    end: number;
    granularity?: "HALF_HOUR" | "DAILY" | "MONTHLY";
    phoneNumbers?: string[];
    dimensions?: string[];
  }
) {
  const parts = [
    `pricing_analytics.start(${assertUnixSeconds(opts.start, "start")})`,
    `end(${assertUnixSeconds(opts.end, "end")})`,
    `granularity(${opts.granularity || "DAILY"})`,
    'metric_types(["VOLUME"])',
  ];
  if (opts.phoneNumbers?.length) parts.push(`phone_numbers(${JSON.stringify(opts.phoneNumbers)})`);
  if (opts.dimensions?.length) parts.push(`dimensions(${JSON.stringify(opts.dimensions)})`);
  return metaGet<Record<string, unknown>>(base, token, `/${wabaId}`, { fields: parts.join(".") });
}

export async function getTemplateAnalytics(
  base: string,
  token: string,
  wabaId: string,
  opts: {
    start: number;
    end: number;
    templateIds: string[];
    granularity?: "DAILY";
    metricTypes?: Array<"SENT" | "DELIVERED" | "READ" | "CLICKED" | "COST">;
  }
) {
  const templateIds = opts.templateIds.filter((id) => /^\d+$/.test(id)).slice(0, 10);
  if (!templateIds.length) throw new Error("templateIds debe traer al menos un id numérico");
  return metaGet<Record<string, unknown>>(base, token, `/${wabaId}/template_analytics`, {
    start: String(assertUnixSeconds(opts.start, "start")),
    end: String(assertUnixSeconds(opts.end, "end")),
    granularity: opts.granularity || "DAILY",
    metric_types: (opts.metricTypes || ["SENT", "DELIVERED", "READ", "CLICKED"]).join(","),
    template_ids: JSON.stringify(templateIds),
  });
}

export async function getWabaActivities(
  base: string,
  token: string,
  wabaId: string,
  opts?: { limit?: number }
) {
  const limit = Math.min(Math.max(opts?.limit || 50, 1), 100);
  return metaGet<{ data?: unknown[]; paging?: { next?: string } }>(base, token, `/${wabaId}/activities`, {
    fields: "id,actor_business_id,actor_id,category,event_type,timestamp",
    limit: String(limit),
  });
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
          "id,name,language,category,sub_category,status,components,quality_score,rejected_reason,previous_category,correct_category,parameter_format,message_send_ttl_seconds,last_updated_time,health_status",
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
  const res = await fetch(url, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${token}`,
    },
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
  const res = await fetch(url, {
    method: "DELETE",
    headers: { Authorization: `Bearer ${token}` },
  });
  const json: any = await res.json().catch(() => ({}));
  if (!res.ok) throw new MetaError(json?.error?.message || `Meta respondió ${res.status}`, res.status, json);
  return json;
}