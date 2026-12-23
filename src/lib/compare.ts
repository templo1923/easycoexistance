export type CompareStatus =
  | "match"
  | "diff"
  | "easy_only"
  | "meta_only"
  | "unavailable";

export type CompareRow = {
  key: string;
  label: string;
  easy: unknown;
  meta: unknown;
  status: CompareStatus;
  note?: string;
};

type RowOptions = {
  normalize?: (value: unknown) => string;
  metaAvailable?: boolean;
  note?: string;
  easyOnly?: boolean;
  metaOnly?: boolean;
};

function isEmpty(value: unknown) {
  return value === null || value === undefined || (typeof value === "string" && value.trim() === "");
}

function clean(value: unknown) {
  return isEmpty(value) ? null : value;
}

function comparable(value: unknown) {
  if (value === null || value === undefined) return "";
  if (typeof value === "boolean") return value ? "true" : "false";
  if (typeof value === "object") return JSON.stringify(value);
  return String(value);
}

function normText(value: unknown) {
  return comparable(value).trim().toLowerCase();
}

function normPhone(value: unknown) {
  return comparable(value).replace(/\D/g, "");
}

function normUpper(value: unknown) {
  return comparable(value).trim().toUpperCase();
}

function normBool(value: unknown) {
  return comparable(value).trim().toLowerCase() === "true" ? "true" : "false";
}

function makeRow(
  key: string,
  label: string,
  easyValue: unknown,
  metaValue: unknown,
  options: RowOptions = {}
): CompareRow {
  const easy = clean(easyValue);
  const meta = clean(metaValue);
  const metaAvailable = options.metaAvailable !== false;

  let status: CompareStatus;
  if (options.easyOnly) {
    status = easy === null ? "unavailable" : "easy_only";
  } else if (options.metaOnly) {
    status = meta === null || !metaAvailable ? "unavailable" : "meta_only";
  } else if (easy === null && meta === null) {
    status = "unavailable";
  } else if (!metaAvailable) {
    status = "unavailable";
  } else if (easy === null) {
    status = "meta_only";
  } else if (meta === null) {
    status = "easy_only";
  } else {
    const a = options.normalize ? options.normalize(easy) : comparable(easy);
    const b = options.normalize ? options.normalize(meta) : comparable(meta);
    status = a === b ? "match" : "diff";
  }

  return { key, label, easy, meta, status, note: options.note };
}

export type CompareProvider = "easy" | "openbsp";

export function buildComparison(
  easy: any,
  meta: any,
  metaAvailable: boolean,
  provider: CompareProvider = "easy"
): CompareRow[] {
  const e = easy || {};
  const isOpenBsp = provider === "openbsp";
  const providerFull = isOpenBsp ? "OpenBSP" : "EasyCoexistence";
  const phone = meta?.phone || {};
  const waba = meta?.waba || {};
  const rawProfile = meta?.profile;
  const profile =
    rawProfile && Array.isArray(rawProfile.data)
      ? rawProfile.data[0] || {}
      : rawProfile || {};
  const blocked = meta?.blocked?.data;
  const apps = meta?.subscribed_apps?.data;

  const providerRows = isOpenBsp
    ? [
        makeRow("easy_connection_id", "Address (OpenBSP)", e.id, null, { easyOnly: true }),
        makeRow("external_ref", "External ref", e.external_ref, null, { easyOnly: true }),
        makeRow("webhook", "Webhook (OpenBSP)", e.webhook_url, null, { easyOnly: true }),
      ]
    : [
        makeRow("easy_connection_id", "Connection ID (Easy)", e.id, null, { easyOnly: true }),
        makeRow("external_ref", "External ref", e.external_ref, null, { easyOnly: true }),
        makeRow("webhook", "Webhook (Easy)", e.webhook_url, null, { easyOnly: true }),
        makeRow("inbound", "Inbound (Easy)", e.inbound_mode, null, { easyOnly: true }),
        makeRow("block_code", "Código de bloqueo (Easy)", e.sending_block_code, null, {
          easyOnly: true,
        }),
      ];

  return [
    makeRow("phone", "Número", e.phone, phone.display_phone_number, {
      normalize: normPhone,
      metaAvailable,
    }),
    makeRow("name", "Nombre", e.name, phone.verified_name, {
      normalize: normText,
      metaAvailable,
    }),
    makeRow("waba_id", "WABA ID", e.waba_id, waba.id, {
      normalize: normText,
      metaAvailable,
    }),
    makeRow("phone_number_id", "Phone Number ID", e.phone_number_id, phone.id, {
      normalize: normText,
      metaAvailable,
    }),
    makeRow("status", "Estado", e.status, phone.status, {
      normalize: normText,
      metaAvailable,
    }),
    makeRow("quality", "Calidad", e.quality_rating, phone.quality_rating, {
      normalize: normUpper,
      metaAvailable,
    }),
    makeRow("tier", "Límite", e.messaging_tier, phone.messaging_limit_tier, {
      normalize: normUpper,
      metaAvailable,
    }),
    makeRow("sending", "Envío", e.sending_health, phone.health_status?.can_send_message, {
      normalize: normUpper,
      metaAvailable,
    }),
    makeRow("token", "Token válido", e.token_ready, metaAvailable ? true : null, {
      normalize: normBool,
      metaAvailable,
      note: `Meta solo responde si el token entregado por ${providerFull} es válido.`,
    }),

    ...providerRows,

    makeRow("meta_name_status", "name_status (Meta)", null, phone.name_status, {
      metaAvailable,
      metaOnly: true,
    }),
    makeRow("meta_code_verification", "Verificación de código (Meta)", null, phone.code_verification_status, {
      metaAvailable,
      metaOnly: true,
    }),
    makeRow("meta_platform", "platform_type (Meta)", null, phone.platform_type, {
      metaAvailable,
      metaOnly: true,
    }),
    makeRow("meta_account_mode", "account_mode (Meta)", null, phone.account_mode, {
      metaAvailable,
      metaOnly: true,
    }),
    makeRow("meta_throughput", "Throughput (Meta)", null, phone.throughput?.level, {
      metaAvailable,
      metaOnly: true,
    }),
    makeRow("meta_pin", "PIN activo (Meta)", null, phone.is_pin_enabled, {
      metaAvailable,
      metaOnly: true,
    }),
    makeRow("meta_official", "Cuenta oficial (Meta)", null, phone.is_official_business_account, {
      metaAvailable,
      metaOnly: true,
    }),
    makeRow("meta_onboarded", "Onboarding (Meta)", null, phone.last_onboarded_time, {
      metaAvailable,
      metaOnly: true,
    }),
    makeRow("meta_portfolio", "Negocio (Meta)", null, waba.on_behalf_of_business_info?.name, {
      metaAvailable,
      metaOnly: true,
    }),
    makeRow("meta_waba_name", "Nombre WABA (Meta)", null, waba.name, {
      metaAvailable,
      metaOnly: true,
    }),
    makeRow("meta_currency", "Moneda (Meta)", null, waba.currency, {
      metaAvailable,
      metaOnly: true,
    }),
    makeRow("meta_timezone", "Zona horaria (Meta)", null, waba.timezone_id, {
      metaAvailable,
      metaOnly: true,
    }),
    makeRow("meta_namespace", "Namespace plantillas (Meta)", null, waba.message_template_namespace, {
      metaAvailable,
      metaOnly: true,
    }),
    makeRow("meta_account_review", "Revisión de cuenta (Meta)", null, waba.account_review_status, {
      metaAvailable,
      metaOnly: true,
    }),
    makeRow("meta_business_verification", "Verificación de empresa (Meta)", null, waba.business_verification_status, {
      metaAvailable,
      metaOnly: true,
    }),
    makeRow("meta_ownership", "ownership_type (Meta)", null, waba.ownership_type, {
      metaAvailable,
      metaOnly: true,
    }),
    makeRow("meta_profile_about", "About (Meta)", null, profile.about, {
      metaAvailable,
      metaOnly: true,
    }),
    makeRow("meta_profile_description", "Descripción (Meta)", null, profile.description, {
      metaAvailable,
      metaOnly: true,
    }),
    makeRow("meta_profile_email", "Email (Meta)", null, profile.email, {
      metaAvailable,
      metaOnly: true,
    }),
    makeRow(
      "meta_profile_websites",
      "Sitios web (Meta)",
      null,
      Array.isArray(profile.websites) ? profile.websites.join(", ") : profile.websites,
      { metaAvailable, metaOnly: true }
    ),
    makeRow("meta_profile_vertical", "Categoría (Meta)", null, profile.vertical, {
      metaAvailable,
      metaOnly: true,
    }),
    makeRow("meta_blocked", "Usuarios bloqueados (Meta)", null, Array.isArray(blocked) ? blocked.length : null, {
      metaAvailable,
      metaOnly: true,
    }),
    makeRow(
      "meta_apps",
      "Apps suscritas (Meta)",
      null,
      Array.isArray(apps)
        ? apps
            .map((app: any) => app?.whatsapp_business_api_data?.name || app?.name || app?.id)
            .filter(Boolean)
            .join(", ") || "Ninguna"
        : null,
      { metaAvailable, metaOnly: true }
    ),
  ];
}
