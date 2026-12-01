-- Coexis Panel — esquema Postgres (Supabase / Neon)
-- Acceso solo desde servidor con service role. RLS activado sin políticas anon.

create extension if not exists pgcrypto;

-- ---------------------------------------------------------------------------
-- Tenants
-- ---------------------------------------------------------------------------
create table accounts (
  id              uuid primary key default gen_random_uuid(),
  owner_user_id   text not null,                 -- Clerk user id
  email           text,
  name            text,
  created_at      timestamptz not null default now()
);
create unique index accounts_owner_uidx on accounts (owner_user_id);

create table subscriptions (
  id                    uuid primary key default gen_random_uuid(),
  account_id            uuid not null references accounts(id) on delete cascade,
  plan                  text not null default 'per_connection',
  status                text not null default 'inactive',  -- inactive|active|past_due|canceled
  connections_paid      int  not null default 0,
  stripe_customer_id    text,
  stripe_subscription_id text,
  current_period_end    timestamptz,
  created_at            timestamptz not null default now(),
  updated_at            timestamptz not null default now(),
  unique (account_id)
);

-- ---------------------------------------------------------------------------
-- Conexiones (un número de WhatsApp)
-- ---------------------------------------------------------------------------
create table connections (
  id                       uuid primary key default gen_random_uuid(),
  account_id               uuid not null references accounts(id) on delete cascade,

  -- identidad en Easy
  easy_connection_id       text unique not null,
  easy_connect_session_id  text,
  external_ref             text unique not null,       -- acct_<short>_<slug>

  -- datos del número
  phone                    text,
  display_name             text,
  waba_id                  text,
  phone_number_id          text,
  connection_type          text not null default 'coexistence',

  -- estado (Easy)
  status                   text,                        -- connected|degraded|disconnected|banned|suspended|removed|unknown
  quality_rating           text,                        -- GREEN|YELLOW|RED
  messaging_tier           text,                        -- TIER_1K|TIER_10K|TIER_100K|TIER_UNLIMITED
  sending_health           text,                        -- AVAILABLE|LIMITED|BLOCKED
  sending_block_code       text,
  sending_blocked_since    timestamptz,
  token_ready              boolean not null default false,
  inbound_mode             text not null default 'direct',

  -- webhook (verify_token cifrado AES-256-GCM)
  webhook_url              text,
  webhook_verify_token_enc text,

  -- fechas
  connected_at             timestamptz,
  last_activity_at         timestamptz,
  last_synced_at           timestamptz,
  plan_paid                boolean not null default false,
  created_at               timestamptz not null default now(),
  updated_at               timestamptz not null default now()
);
create index connections_account_idx on connections (account_id);
create index connections_waba_idx on connections (waba_id);
create index connections_status_idx on connections (account_id, status);

-- ---------------------------------------------------------------------------
-- Timeline / eventos
-- ---------------------------------------------------------------------------
create table connection_events (
  id                  uuid primary key default gen_random_uuid(),
  connection_id       uuid not null references connections(id) on delete cascade,
  source              text not null default 'easy',     -- easy|meta|ours
  type                text not null,
  summary             text,
  payload             jsonb,
  external_event_id   text unique,                       -- dedupe
  occurred_at         timestamptz not null default now(),
  created_at          timestamptz not null default now()
);
create index connection_events_conn_idx on connection_events (connection_id, occurred_at desc);

-- Bandeja cruda de eventos de Easy (antes de procesar)
create table events_inbox (
  id            text primary key,                        -- delivery id
  event         text not null,
  connection_id text,
  payload       jsonb not null,
  received_at   timestamptz not null default now(),
  processed_at  timestamptz
);

-- ---------------------------------------------------------------------------
-- Plantillas (cache de Meta)
-- ---------------------------------------------------------------------------
create table templates (
  id                uuid primary key default gen_random_uuid(),
  connection_id     uuid not null references connections(id) on delete cascade,
  waba_id           text not null,
  meta_template_id  text,
  name              text not null,
  language          text not null,
  category          text,                                -- MARKETING|UTILITY|AUTHENTICATION
  status            text,                                -- APPROVED|PENDING|REJECTED|PAUSED|...
  quality_score     text,                                -- GREEN|YELLOW|RED
  rejected_reason   text,
  components        jsonb,
  last_synced_at    timestamptz not null default now(),
  unique (connection_id, name, language)
);
create index templates_conn_idx on templates (connection_id, status);

-- ---------------------------------------------------------------------------
-- Alertas
-- ---------------------------------------------------------------------------
create table alerts (
  id             uuid primary key default gen_random_uuid(),
  account_id     uuid not null references accounts(id) on delete cascade,
  connection_id  uuid references connections(id) on delete cascade,
  type           text not null,        -- disconnected|token_missing|sending_blocked|quality_red|webhook_failing|app_inactive_14d
  severity       text not null default 'warning',  -- info|warning|critical
  title          text not null,
  message        text,
  status         text not null default 'open',     -- open|acknowledged|resolved
  created_at     timestamptz not null default now(),
  resolved_at    timestamptz
);
create index alerts_account_idx on alerts (account_id, status, created_at desc);
create index alerts_conn_idx on alerts (connection_id, status);

-- ---------------------------------------------------------------------------
-- Ping manual de webhook
-- ---------------------------------------------------------------------------
create table webhook_probes (
  id            uuid primary key default gen_random_uuid(),
  connection_id uuid not null references connections(id) on delete cascade,
  url           text not null,
  ok            boolean not null,
  status_code   int,
  latency_ms    int,
  error         text,
  checked_at    timestamptz not null default now()
);
create index webhook_probes_conn_idx on webhook_probes (connection_id, checked_at desc);

-- ---------------------------------------------------------------------------
-- updated_at
-- ---------------------------------------------------------------------------
create or replace function set_updated_at() returns trigger as $$
begin
  new.updated_at = now();
  return new;
end;
$$ language plpgsql;

create trigger connections_updated_at before update on connections
  for each row execute function set_updated_at();
create trigger subscriptions_updated_at before update on subscriptions
  for each row execute function set_updated_at();

-- ---------------------------------------------------------------------------
-- RLS: solo service role (servidor). Sin políticas anon/authenticated.
-- ---------------------------------------------------------------------------
alter table accounts          enable row level security;
alter table subscriptions     enable row level security;
alter table connections       enable row level security;
alter table connection_events enable row level security;
alter table events_inbox      enable row level security;
alter table templates         enable row level security;
alter table alerts            enable row level security;
alter table webhook_probes    enable row level security;
