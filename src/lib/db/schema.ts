import {
  pgTable,
  uuid,
  text,
  boolean,
  integer,
  timestamp,
  jsonb,
  index,
  uniqueIndex,
} from "drizzle-orm/pg-core";

export const accounts = pgTable(
  "accounts",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    ownerUserId: text("owner_user_id").notNull(),
    email: text("email"),
    name: text("name"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [uniqueIndex("accounts_owner_uidx").on(t.ownerUserId)]
);

export const accountSettings = pgTable("account_settings", {
  accountId: uuid("account_id")
    .primaryKey()
    .references(() => accounts.id, { onDelete: "cascade" }),
  alertLocale: text("alert_locale").notNull().default("es"),
  lifecycleUrl: text("lifecycle_url"),
  lifecycleSecretEnc: text("lifecycle_secret_enc"),
  brandName: text("brand_name"),
  brandLogoUrl: text("brand_logo_url"),
  brandColor: text("brand_color").notNull().default("#097a50"),
  supportEmail: text("support_email"),
  website: text("website"),
  intro: text("intro"),
  defaultLocale: text("default_locale").notNull().default("es"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

export const alertDestinations = pgTable(
  "alert_destinations",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    accountId: uuid("account_id")
      .notNull()
      .references(() => accounts.id, { onDelete: "cascade" }),
    type: text("type").notNull().default("slack"),
    label: text("label"),
    urlEnc: text("url_enc").notNull(),
    active: boolean("active").notNull().default(true),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("alert_destinations_account_idx").on(t.accountId, t.createdAt)]
);

export const lifecycleDeliveries = pgTable(
  "lifecycle_deliveries",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    accountId: uuid("account_id")
      .notNull()
      .references(() => accounts.id, { onDelete: "cascade" }),
    event: text("event").notNull(),
    url: text("url").notNull(),
    status: text("status").notNull().default("pending"),
    responseStatus: integer("response_status"),
    error: text("error"),
    payload: jsonb("payload"),
    attempts: integer("attempts").notNull().default(1),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    deliveredAt: timestamp("delivered_at", { withTimezone: true }),
  },
  (t) => [index("lifecycle_deliveries_account_idx").on(t.accountId, t.createdAt)]
);

export const subscriptions = pgTable(
  "subscriptions",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    accountId: uuid("account_id")
      .notNull()
      .references(() => accounts.id, { onDelete: "cascade" }),
    plan: text("plan").notNull().default("per_connection"),
    status: text("status").notNull().default("inactive"),
    connectionsPaid: integer("connections_paid").notNull().default(0),
    stripeCustomerId: text("stripe_customer_id"),
    stripeSubscriptionId: text("stripe_subscription_id"),
    currentPeriodEnd: timestamp("current_period_end", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [uniqueIndex("subscriptions_account_idx").on(t.accountId)]
);

export const tenants = pgTable(
  "tenants",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    accountId: uuid("account_id")
      .notNull()
      .references(() => accounts.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    externalRef: text("external_ref").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex("tenants_account_ref_idx").on(t.accountId, t.externalRef),
    index("tenants_account_idx").on(t.accountId, t.createdAt),
  ]
);

export const connections = pgTable(
  "connections",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    accountId: uuid("account_id")
      .notNull()
      .references(() => accounts.id, { onDelete: "cascade" }),
    tenantId: uuid("tenant_id").references(() => tenants.id, { onDelete: "set null" }),

    provider: text("provider").notNull().default("easy"),
    easyConnectionId: text("easy_connection_id").unique(),
    easyConnectSessionId: text("easy_connect_session_id"),
    openbspAddress: text("openbsp_address"),
    openbspService: text("openbsp_service"),
    externalRef: text("external_ref").notNull().unique(),

    phone: text("phone"),
    displayName: text("display_name"),
    wabaId: text("waba_id"),
    phoneNumberId: text("phone_number_id"),
    connectionType: text("connection_type").notNull().default("coexistence"),

    status: text("status"),
    qualityRating: text("quality_rating"),
    messagingTier: text("messaging_tier"),
    sendingHealth: text("sending_health"),
    sendingBlockCode: text("sending_block_code"),
    sendingBlockedSince: timestamp("sending_blocked_since", { withTimezone: true }),
    tokenReady: boolean("token_ready").notNull().default(false),
    inboundMode: text("inbound_mode").notNull().default("direct"),

    webhookUrl: text("webhook_url"),
    webhookVerifyTokenEnc: text("webhook_verify_token_enc"),
    webhookSecretEnc: text("webhook_secret_enc"),
    inboundForwardUrl: text("inbound_forward_url"),
    inboundForwardSecretEnc: text("inbound_forward_secret_enc"),

    connectedAt: timestamp("connected_at", { withTimezone: true }),
    lastActivityAt: timestamp("last_activity_at", { withTimezone: true }),
    lastSyncedAt: timestamp("last_synced_at", { withTimezone: true }),
    planPaid: boolean("plan_paid").notNull().default(false),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index("connections_account_idx").on(t.accountId),
    index("connections_tenant_idx").on(t.tenantId),
    index("connections_waba_idx").on(t.wabaId),
    index("connections_status_idx").on(t.accountId, t.status),
    uniqueIndex("connections_openbsp_address_idx").on(t.openbspService, t.openbspAddress),
  ]
);

export const apiKeys = pgTable(
  "api_keys",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    accountId: uuid("account_id")
      .notNull()
      .references(() => accounts.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    prefix: text("prefix").notNull(),
    keyHash: text("key_hash").notNull().unique(),
    scopes: jsonb("scopes").$type<string[]>().notNull().default([]),
    lastUsedAt: timestamp("last_used_at", { withTimezone: true }),
    revokedAt: timestamp("revoked_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("api_keys_account_idx").on(t.accountId, t.revokedAt)]
);

export const onboardingLinks = pgTable(
  "onboarding_links",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    accountId: uuid("account_id")
      .notNull()
      .references(() => accounts.id, { onDelete: "cascade" }),
    tenantId: uuid("tenant_id")
      .notNull()
      .references(() => tenants.id, { onDelete: "cascade" }),
    token: text("token").notNull().unique(),
    provider: text("provider").notNull().default("easy"),
    label: text("label"),
    webhookUrl: text("webhook_url"),
    webhookVerifyTokenEnc: text("webhook_verify_token_enc"),
    pendingExternalRef: text("pending_external_ref"),
    pendingSessionId: text("pending_session_id"),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    usedAt: timestamp("used_at", { withTimezone: true }),
    connectionId: uuid("connection_id").references(() => connections.id, { onDelete: "set null" }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index("onboarding_links_account_idx").on(t.accountId, t.createdAt),
    index("onboarding_links_tenant_idx").on(t.tenantId, t.createdAt),
  ]
);

export const openbspSessions = pgTable(
  "openbsp_sessions",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    accountId: uuid("account_id")
      .notNull()
      .references(() => accounts.id, { onDelete: "cascade" }),
    tenantId: uuid("tenant_id").references(() => tenants.id, { onDelete: "set null" }),
    onboardingLinkId: uuid("onboarding_link_id").references(() => onboardingLinks.id, {
      onDelete: "set null",
    }),
    connectionId: uuid("connection_id").references(() => connections.id, {
      onDelete: "set null",
    }),
    tokenId: text("token_id").notNull().unique(),
    service: text("service").notNull().default("whatsapp"),
    externalRef: text("external_ref").notNull(),
    label: text("label"),
    webhookUrl: text("webhook_url"),
    verifyTokenEnc: text("verify_token_enc"),
    verifyTokenHash: text("verify_token_hash"),
    address: text("address"),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    claimedAt: timestamp("claimed_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index("openbsp_sessions_account_idx").on(t.accountId, t.createdAt),
    index("openbsp_sessions_verify_idx").on(t.verifyTokenHash),
  ]
);

export const connectionEvents = pgTable(
  "connection_events",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    connectionId: uuid("connection_id")
      .notNull()
      .references(() => connections.id, { onDelete: "cascade" }),
    source: text("source").notNull().default("easy"),
    type: text("type").notNull(),
    summary: text("summary"),
    payload: jsonb("payload"),
    externalEventId: text("external_event_id").unique(),
    occurredAt: timestamp("occurred_at", { withTimezone: true }).notNull().defaultNow(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("connection_events_conn_idx").on(t.connectionId, t.occurredAt)]
);

export const eventsInbox = pgTable("events_inbox", {
  id: text("id").primaryKey(),
  event: text("event").notNull(),
  connectionId: text("connection_id"),
  payload: jsonb("payload").notNull(),
  receivedAt: timestamp("received_at", { withTimezone: true }).notNull().defaultNow(),
  processedAt: timestamp("processed_at", { withTimezone: true }),
});

export const templates = pgTable(
  "templates",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    connectionId: uuid("connection_id")
      .notNull()
      .references(() => connections.id, { onDelete: "cascade" }),
    wabaId: text("waba_id").notNull(),
    metaTemplateId: text("meta_template_id"),
    name: text("name").notNull(),
    language: text("language").notNull(),
    category: text("category"),
    status: text("status"),
    qualityScore: text("quality_score"),
    rejectedReason: text("rejected_reason"),
    components: jsonb("components"),
    lastSyncedAt: timestamp("last_synced_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex("templates_conn_name_lang_idx").on(t.connectionId, t.name, t.language),
    index("templates_conn_idx").on(t.connectionId, t.status),
  ]
);

export const alerts = pgTable(
  "alerts",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    accountId: uuid("account_id")
      .notNull()
      .references(() => accounts.id, { onDelete: "cascade" }),
    connectionId: uuid("connection_id").references(() => connections.id, { onDelete: "cascade" }),
    type: text("type").notNull(),
    severity: text("severity").notNull().default("warning"),
    title: text("title").notNull(),
    message: text("message"),
    status: text("status").notNull().default("open"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    resolvedAt: timestamp("resolved_at", { withTimezone: true }),
  },
  (t) => [
    index("alerts_account_idx").on(t.accountId, t.status, t.createdAt),
    index("alerts_conn_idx").on(t.connectionId, t.status),
  ]
);

export const webhookProbes = pgTable(
  "webhook_probes",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    connectionId: uuid("connection_id")
      .notNull()
      .references(() => connections.id, { onDelete: "cascade" }),
    url: text("url").notNull(),
    ok: boolean("ok").notNull(),
    statusCode: integer("status_code"),
    latencyMs: integer("latency_ms"),
    error: text("error"),
    checkedAt: timestamp("checked_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("webhook_probes_conn_idx").on(t.connectionId, t.checkedAt)]
);

export const paymentProviders = pgTable(
  "payment_providers",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    name: text("name").notNull(),
    kind: text("kind").notNull(),
    country: text("country").notNull().default("CO"),
    currency: text("currency").notNull().default("COP"),
    enabled: boolean("enabled").notNull().default(false),
    testMode: boolean("test_mode").notNull().default(true),
    sortOrder: integer("sort_order").notNull().default(0),
    publicConfig: jsonb("public_config").$type<Record<string, string>>(),
    secretEnc: text("secret_enc"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("payment_providers_enabled_idx").on(t.enabled, t.sortOrder)]
);

export type Connection = typeof connections.$inferSelect;
export type AccountSettings = typeof accountSettings.$inferSelect;
export type AlertDestination = typeof alertDestinations.$inferSelect;
export type Tenant = typeof tenants.$inferSelect;
export type ApiKey = typeof apiKeys.$inferSelect;
export type OnboardingLink = typeof onboardingLinks.$inferSelect;
export type OpenbspSession = typeof openbspSessions.$inferSelect;
export type PaymentProvider = typeof paymentProviders.$inferSelect;
export type Template = typeof templates.$inferSelect;
export type Alert = typeof alerts.$inferSelect;
