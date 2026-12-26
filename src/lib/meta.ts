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
      id: ["PHONE_NUMBER", "WABA"].includes(entity.entity_type ?? "") ? entity.id : undefined,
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
    matchesExpected?: boolean;
  }>;
  conflicts?: string[];
  note?: string;
};

export type SubscriptionSummary = {
  state: "subscribed" | "none" | "unknown";
  appCount: number;
  expectedAppSubscribed?: boolean;
  note?: string;
};

export type BusinessSummary = {
  status?: string;
  source?: "business" | "waba";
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
  note?: string;
};

export type ProfileSummary = {
  loaded: boolean;
  fields: string[];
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
    metaGet<{
      data?: { id?: string; display_phone_number?: string; status?: string; quality_rating?: string }[];
      paging?: { next?: string };
    }>(base, token, `/${wabaId}/phone_numbers`, {
      fields: "id,display_phone_number,status,quality_rating",
      limit: "100",
    }),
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
        status?: string;
        category?: string;
        language?: string;
        quality_score?: string | { score?: string; date?: number };
        rejected_reason?: string;
        last_updated_time?: string;
      }>;
      paging?: { next?: string };
    }>(base, token, `/${wabaId}/message_templates`, {
      fields: "id,status,category,language,quality_score,rejected_reason,last_updated_time",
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
  const phoneList = numbersRes.status === "fulfilled" ? numbersRes.value : null;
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
      const business = await metaGet<{ id?: string; verification_status?: string }>(
        base,
        token,
        `/${businessId}`,
        { fields: "id,verification_status" }
      );
      if (business.id === businessId && typeof business.verification_status === "string") {
        businessSummary = { status: business.verification_status.toLowerCase(), source: "business" };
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
          ? "Token funcional: responde correctamente a las consultas del número y la cuenta. La caducidad no está confirmada porque Meta no la deja leer sin las credenciales de la app dueña."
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
          detail: "Meta confirma whatsapp_business_management y whatsapp_business_messaging.",
        }
      : permissionState === "missing"
        ? {
            id: "token_permissions",
            group: "token",
            label: "Permisos del token",
            state: missingPermissions.includes("whatsapp_business_management") ? "blocked" : "review",
            detail: `Falta el permiso ${missingPermissions.join(" y ")} en la credencial. Revisa los permisos de la app en Meta.`,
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
    templatesSummary = {
      state: approvedRows.length ? "available" : partial ? "unknown" : "none",
      approved: approvedRows.length,
      partial,
      categories,
      languages,
      counts,
      quality,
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
  const profileSummary: ProfileSummary = profileUnwrapped
    ? {
        loaded: true,
        fields: profileFields,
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

  checks.push({
    id: "phone_access",
    group: "connection",
    label: "Acceso del token al número",
    state: phoneReadable ? "ok" : "review",
    detail: phoneReadable
      ? "Meta devolvió el número consultado."
      : phone.error || "Meta no devolvió el número solicitado.",
  });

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
      ? BLOCKED_PHONE_STATUSES.includes(phoneStatus)
        ? `Meta informa el estado ${phoneStatus}. Revisa el número en WhatsApp Manager.`
        : `Meta informa el estado ${phoneStatus}.`
      : "Meta no devolvió el estado del número.",
  });

  const nameStatus = typeof phone.name_status === "string" ? phone.name_status.toUpperCase() : "";
  const newNameStatus = typeof phone.new_name_status === "string" ? phone.new_name_status.toUpperCase() : "";
  if (nameStatus || (newNameStatus && newNameStatus !== "NONE")) {
    const parts: string[] = [];
    let nameState: HealthCheckState = "info";
    if (nameStatus) {
      if (["APPROVED", "AVAILABLE_WITHOUT_REVIEW"].includes(nameStatus)) {
        nameState = "ok";
        parts.push(
          nameStatus === "APPROVED"
            ? "Nombre aprobado según Meta."
            : "Nombre disponible sin revisión según Meta."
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
      detail:
        quality === "GREEN"
          ? "Meta reporta calidad verde."
          : quality === "YELLOW"
            ? "Meta reporta calidad amarilla. Revisa la calidad en WhatsApp Manager."
            : quality === "RED"
              ? "Meta reporta calidad roja. Reduce el envío hasta recuperarla."
              : quality
                ? `Meta reporta calidad ${quality}.`
                : "Meta no devolvió la calidad del número.",
    });
  }

  const codeStatus =
    typeof phone.code_verification_status === "string" ? phone.code_verification_status.toUpperCase() : "";
  if (codeStatus || phoneReadable) {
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
  if (mode !== "unknown" || platform || accountMode || phoneReadable) {
    const typeParts = [
      mode === "coexistence" ? "Coexistencia" : mode === "dedicated" ? "Dedicado" : "",
      platform ? `Plataforma ${platform}` : "",
      accountMode ? `Modo ${accountMode}` : "",
    ].filter(Boolean);
    const platformMismatch = Boolean(platform && platform !== "CLOUD_API");
    const sandbox = accountMode === "SANDBOX";
    if (connectionTypeMismatch) {
      typeParts.push(
        `No coincide con el tipo registrado en Coexis (${
          context?.connectionType === "coexistence" ? "Coexistencia" : "Dedicado"
        }).`
      );
    }
    if (platformMismatch) typeParts.push("La plataforma no es Cloud API.");
    if (sandbox) typeParts.push("La cuenta está en modo SANDBOX.");
    checks.push({
      id: "connection_type",
      group: "connection",
      label: "Tipo de conexión",
      state: connectionTypeMismatch || platformMismatch || sandbox ? "review" : typeParts.length ? "ok" : "unknown",
      detail: typeParts.length ? `${typeParts.join(" · ")}.` : "Meta no devolvió el tipo de conexión del número.",
    });
  }

  const capacityTier =
    phone.whatsapp_business_manager_messaging_limit ||
    phone.messaging_limit_tier ||
    (typeof waba.whatsapp_business_manager_messaging_limit === "string"
      ? waba.whatsapp_business_manager_messaging_limit
      : undefined);
  const throughput = typeof phone.throughput?.level === "string" ? phone.throughput.level : undefined;
  const capacityParts = [
    capacityTier ? `Límite ${capacityTier}` : "",
    throughput ? `Throughput ${throughput}` : "",
    typeof phone.is_official_business_account === "boolean"
      ? `Cuenta oficial: ${phone.is_official_business_account ? "sí" : "no"}`
      : "",
    typeof phone.is_pin_enabled === "boolean" ? `PIN activo: ${phone.is_pin_enabled ? "sí" : "no"}` : "",
  ].filter(Boolean);
  if (capacityParts.length) {
    checks.push({
      id: "phone_capacity",
      group: "connection",
      label: "Capacidad y datos del número",
      state: "info",
      detail: `${capacityParts.join(" · ")}.`,
    });
  }

  checks.push(permissionCheck, tokenCheck);

  const webhookSourceLabel = webhookSummary.source ? WEBHOOK_SOURCE_LABELS[webhookSummary.source] : "";
  const webhookCheck: HealthCheck =
    webhookState === "match"
      ? {
          id: "webhook_url",
          group: "webhook",
          label: "URL del webhook según Meta",
          state: webhookConflict ? "review" : "ok",
          detail: webhookConflict
            ? "Un nivel del webhook coincide con Coexis, pero otro nivel apunta a una URL distinta. Revisa el override antes de confiar en la recepción."
            : `Meta entregará los eventos a la URL configurada en Coexis (nivel: ${webhookSourceLabel}).`,
        }
      : webhookState === "different"
        ? {
            id: "webhook_url",
            group: "webhook",
            label: "URL del webhook según Meta",
            state: "review",
            detail: `Meta apunta a otra URL de webhook (nivel: ${webhookSourceLabel}). Reconecta la conexión para actualizarla.`,
          }
        : webhookState === "configured"
          ? {
              id: "webhook_url",
              group: "webhook",
              label: "URL del webhook según Meta",
              state: "info",
              detail: `Meta tiene configurada una URL de webhook (nivel: ${webhookSourceLabel}); no hay URL guardada en Coexis para comparar.`,
            }
          : webhookState === "missing"
            ? {
                id: "webhook_url",
                group: "webhook",
                label: "URL del webhook según Meta",
                state: "review",
                detail: "Meta no tiene una URL de webhook configurada para esta conexión. Los mensajes no llegarían a tu panel.",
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
          ? "Hay aplicaciones suscritas, pero no la aplicación esperada para esta conexión."
          : `Meta confirma ${subscriptionSummary.appCount} ${
              subscriptionSummary.appCount === 1 ? "aplicación suscrita" : "aplicaciones suscritas"
            } a la cuenta de WhatsApp.`
        : subscriptionSummary.state === "none"
          ? "No hay aplicaciones suscritas a la cuenta; los mensajes no llegarían al webhook."
          : "Meta no devolvió las aplicaciones suscritas a la cuenta.",
  });

  const wabaStatus = typeof waba.status === "string" ? waba.status.toUpperCase() : "";
  if (wabaStatus || wabaReadable) {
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
      detail: wabaStatus
        ? `Meta informa el estado de la cuenta ${wabaStatus}.`
        : "Meta no devolvió el estado de la cuenta de WhatsApp.",
    });
  }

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
    detail:
      businessSummary.status === "verified"
        ? "Meta confirma que el negocio está verificado."
        : businessSummary.status
          ? `Meta informa la verificación del negocio como "${businessLabel}". Revisa la verificación en la configuración del negocio.`
          : "Meta no devolvió el estado de verificación del negocio.",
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
          ? "Meta aprobó la cuenta."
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
    detail: paymentBlocked
      ? "Meta reporta un error con el método de pago (#141006). Agrega o corrige el método de pago de la cuenta."
      : fundingReadable
        ? hasFunding
          ? "Meta confirma un método de pago asociado a la cuenta. La validez real se confirma en la salud de envío."
          : "Meta no devolvió un método de pago asociado. Revisa la facturación antes de enviar mensajes pagos."
        : "Meta no permitió confirmar el método de pago de la cuenta.",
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
        ? "El número figura en esta cuenta de WhatsApp."
        : numberInAccount === "mismatch"
          ? "El número no figura en esta cuenta de WhatsApp. Revisa los identificadores."
          : "Meta no permitió confirmar que el número pertenezca a esta cuenta.",
  });

  if (phoneList && Array.isArray(phoneList.data)) {
    const total = phoneList.data.length;
    const sample = phoneList.data
      .slice(0, 3)
      .map((number) =>
        [
          typeof number.display_phone_number === "string" ? number.display_phone_number : "",
          typeof number.status === "string" ? number.status : "",
          typeof number.quality_rating === "string" ? `calidad ${number.quality_rating}` : "",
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
          }.`
        : templatesSummary.state === "none"
          ? `Meta no devolvió plantillas aprobadas${templateCountsText ? ` · ${templateCountsText}` : ""}. Puedes recibir mensajes, pero no iniciar conversaciones con plantilla.`
          : templatesSummary.note || "No se pudieron consultar las plantillas de la cuenta.",
  });

  checks.push({
    id: "profile",
    group: "account",
    label: "Perfil de empresa",
    state: profileSummary.loaded ? "info" : "unknown",
    detail: !profileSummary.loaded
      ? profileSummary.note || "No se pudo consultar el perfil del negocio."
      : profileSummary.fields.length
        ? `Datos cargados · ${profileSummary.fields.join(", ")}.`
        : "Meta no devolvió datos cargados en el perfil.",
  });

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
    const parts: string[] = [];
    if (typeof entity.id === "string" && ["PHONE_NUMBER", "WABA"].includes(entityType)) {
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