"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { RefreshCw } from "lucide-react";
import type { getHealth, HealthCheck, HealthCheckState, SendingHealth, SendingStatus } from "@/lib/meta";
import {
  qualityColor,
  qualityLabel,
  statusColor,
  statusLabel,
  tierLabel,
  sendingLabel,
  blockCodeLabel,
  formatDate,
  templateStatusColor,
  templateStatusLabel,
} from "@/lib/format";

type Conn = {
  id: string;
  externalRef: string;
  canEditWebhook?: boolean;
  connectionType?: string;
  phone: string | null;
  displayName: string | null;
  wabaId: string | null;
  phoneNumberId: string | null;
  status: string | null;
  qualityRating: string | null;
  messagingTier: string | null;
  sendingHealth: string | null;
  sendingBlockCode: string | null;
  tokenReady: boolean;
  inboundMode: string;
  webhookUrl: string | null;
  inboundForwardUrl: string | null;
  hasWebhookSecret: boolean;
  hasInboundSecret: boolean;
  connectedAt: string | null;
  lastSyncedAt: string | null;
  access: "owner" | "tenant" | "admin";
};

const TABS = ["Resumen", "Diagnóstico", "Plantillas", "Webhook", "Historial"] as const;
type Tab = (typeof TABS)[number];

async function getJson(url: string, init?: RequestInit) {
  const r = await fetch(url, init);
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j.error || `Error ${r.status}`);
  return j;
}

function Row({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div className="flex items-start justify-between gap-4 border-b border-border py-2 last:border-0">
      <span className="text-sm text-muted">{label}</span>
      <span className="break-all text-right text-sm font-medium">{value ?? "—"}</span>
    </div>
  );
}

function Copy({ value }: { value: string }) {
  const [done, setDone] = useState(false);
  return (
    <button
      className="text-xs font-semibold text-emerald-700 hover:underline"
      onClick={async () => {
        await navigator.clipboard.writeText(value);
        setDone(true);
        setTimeout(() => setDone(false), 1500);
      }}
    >
      {done ? "Copiado" : "Copiar"}
    </button>
  );
}

export default function Detalle() {
  const params = useParams<{ id: string }>();
  const id = params.id;
  const router = useRouter();
  const [conn, setConn] = useState<Conn | null>(null);
  const [tab, setTab] = useState<Tab>("Resumen");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState<"sync" | "delete" | null>(null);

  const load = useCallback(async () => {
    try {
      const j = await getJson(`/api/connections/${id}`);
      setConn(j.connection);
    } catch (e) {
      setError((e as Error).message);
    }
  }, [id]);

  useEffect(() => {
    load();
  }, [load]);

  async function syncNow() {
    setBusy("sync");
    setNotice("");
    try {
      await getJson(`/api/connections/${id}/sync`, { method: "POST" });
      await load();
      setNotice("Datos de la conexión sincronizados.");
    } catch (e) {
      setNotice((e as Error).message);
    } finally {
      setBusy(null);
    }
  }

  async function reconnect() {
    setBusy("sync");
    setNotice("");
    try {
      const j = await getJson(`/api/connections/${id}/reconnect`, { method: "POST" });
      if (j.completion !== "poll") {
        window.location.href = j.url;
        return;
      }
      const width = 480;
      const height = 660;
      const left = Math.max(0, Math.round(window.screen.width / 2 - width / 2));
      const top = Math.max(0, Math.round(window.screen.height / 2 - height / 2));
      const popup = window.open(
        j.url,
        "CoexisReconnect",
        `width=${width},height=${height},top=${top},left=${left},toolbar=no,menubar=no,scrollbars=yes,resizable=no,location=no,status=no`
      );
      if (!popup) throw new Error("Permite las ventanas emergentes del navegador para reconectar WhatsApp.");
      for (let attempt = 0; attempt < 300; attempt += 1) {
        await new Promise((resolve) => setTimeout(resolve, 2000));
        const statusRes = await fetch(
          `/api/connect/finalize?session=${encodeURIComponent(j.sessionId)}&completion=poll`,
          { cache: "no-store" }
        );
        const status = await statusRes.json().catch(() => ({}));
        if (status.connectionId) {
          if (!popup.closed) popup.close();
          await load();
          setNotice("Conexión actualizada.");
          setBusy(null);
          return;
        }
        if (status.expired || statusRes.status === 404) {
          if (!popup.closed) popup.close();
          throw new Error("La sesión expiró. Vuelve a intentar.");
        }
        if (popup.closed) {
          throw new Error("Se cerró la ventana antes de completar la reconexión.");
        }
      }
      if (!popup.closed) popup.close();
      throw new Error("Tiempo de espera agotado.");
    } catch (e) {
      setNotice((e as Error).message);
      setBusy(null);
    }
  }

  async function removeConnection() {
    const removesRemoteConfig = conn?.canEditWebhook;
    if (
      !window.confirm(
        removesRemoteConfig
          ? "¿Eliminar este número del panel? También se intentará eliminar la configuración asociada. Esta acción no se puede deshacer."
          : "¿Eliminar esta conexión del panel? Esta acción no se puede deshacer."
      )
    )
      return;
    setBusy("delete");
    setNotice("");
    try {
      await getJson(`/api/connections/${id}`, { method: "DELETE" });
      router.push("/app/conexiones");
    } catch (e) {
      setNotice((e as Error).message);
      setBusy(null);
    }
  }

  if (error) return <p className="text-sm text-red-600">{error}</p>;
  if (!conn) return <p className="text-sm text-muted">Cargando…</p>;

  return (
    <div className="mx-auto max-w-5xl">
      <Link href="/app/conexiones" className="text-sm text-muted hover:underline">← Conexiones</Link>

      <div className="mt-3 flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-semibold tracking-tight">{conn.displayName || "Sin nombre"}</h1>
          <p className="mt-1 text-sm text-muted">{conn.phone || "—"} · {conn.externalRef}</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <span className={`badge ${statusColor(conn.status)}`}>{statusLabel(conn.status)}</span>
          <span className={`badge ${qualityColor(conn.qualityRating)}`}>Calidad: {qualityLabel(conn.qualityRating)}</span>
          {!conn.tokenReady && <span className="badge border-amber-200 bg-amber-50 text-amber-700">Sin token</span>}
        </div>
      </div>

      <div className="mt-4 flex flex-wrap items-center gap-2">
        <button onClick={syncNow} disabled={!!busy} className="btn-ghost">
          {busy === "sync" ? "Sincronizando…" : "Sincronizar ahora"}
        </button>
        {conn.access !== "tenant" && (
          <button onClick={reconnect} disabled={!!busy} className="btn-ghost">
            Reconectar
          </button>
        )}
        {conn.access !== "tenant" && (
          <button
            onClick={removeConnection}
            disabled={!!busy}
            className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-sm font-semibold text-red-700 hover:bg-red-100 disabled:opacity-50"
          >
            {busy === "delete" ? "Eliminando…" : "Eliminar del panel"}
          </button>
        )}
        {conn.access === "tenant" && (
          <span className="badge border-border bg-surface-2 text-muted">
            Conexión del cliente: modo lectura
          </span>
        )}
      </div>
      {notice && <p className="mt-2 text-sm text-muted">{notice}</p>}

      <div className="mt-5 flex gap-1 overflow-x-auto border-b border-border">
        {TABS.map((t) => (
          <button
            key={t}
            onClick={() => setTab(t)}
            className={`whitespace-nowrap px-4 py-2 text-sm font-semibold ${
              tab === t ? "border-b-2 border-accent text-accent" : "text-muted hover:text-foreground"
            }`}
          >
            {t}
          </button>
        ))}
      </div>

      <div className="mt-5">
        {tab === "Resumen" && <Resumen conn={conn} />}
        {tab === "Diagnóstico" && <Salud conn={conn} />}
        {tab === "Plantillas" && <PlantillasTab id={conn.id} readOnly={conn.access === "tenant"} />}
        {tab === "Webhook" && <Webhook conn={conn} onChange={load} readOnly={conn.access === "tenant"} />}
        {tab === "Historial" && <Historial id={conn.id} />}
      </div>
    </div>
  );
}

function Resumen({ conn }: { conn: Conn }) {
  const [creds, setCreds] = useState<Record<string, string> | null>(null);
  const [err, setErr] = useState("");

  async function reveal() {
    setErr("");
    try {
      const j = await getJson(`/api/connections/${conn.id}/credentials`);
      setCreds(j);
    } catch (e) {
      setErr((e as Error).message);
    }
  }

  return (
    <div className="grid gap-4 lg:grid-cols-2">
      {conn.sendingBlockCode === "141006" && (
        <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-800 lg:col-span-2">
          Meta restringió el envío de este número (<b>141006</b>). Es común en números nuevos o de prueba; el
          panel sigue funcionando, pero los mensajes iniciados por la empresa fallarán hasta que Meta libere la
          restricción.
        </div>
      )}
      <div className="card p-5">
        <h2 className="font-semibold">Datos del número</h2>
        <div className="mt-2">
          <Row label="Número" value={conn.phone} />
          <Row label="Nombre" value={conn.displayName} />
          <Row label="WABA ID" value={conn.wabaId} />
          <Row label="Phone Number ID" value={conn.phoneNumberId} />
          <Row label="Tipo" value={conn.connectionType === "dedicated" ? "Dedicado" : conn.connectionType === "coexistence" ? "Coexistencia" : null} />
          <Row label="External ref" value={conn.externalRef} />
        </div>
      </div>

      <div className="card p-5">
        <h2 className="font-semibold">Estado</h2>
        <div className="mt-2">
          <Row label="Estado" value={statusLabel(conn.status)} />
          <Row label="Calidad" value={qualityLabel(conn.qualityRating)} />
          <Row label="Límite" value={tierLabel(conn.messagingTier)} />
          <Row label="Envío" value={sendingLabel(conn.sendingHealth)} />
          <Row label="Código de bloqueo" value={blockCodeLabel(conn.sendingBlockCode)} />
          <Row label="Token listo" value={conn.tokenReady ? "Sí" : "No"} />
          {conn.canEditWebhook && <Row label="Inbound" value={conn.inboundMode} />}
          <Row label="Conectado" value={formatDate(conn.connectedAt)} />
          <Row label="Última sync" value={formatDate(conn.lastSyncedAt)} />
        </div>
      </div>

      <div className="card p-5 lg:col-span-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-semibold">Credenciales para tu otro panel</h2>
          {conn.access !== "tenant" ? (
            <button onClick={reveal} className="btn-ghost">Mostrar credenciales</button>
          ) : (
            <span className="text-xs text-muted">Solo el cliente dueño de la conexión puede verlas.</span>
          )}
        </div>
        {err && <p className="mt-2 text-sm text-red-600">{err}</p>}
        {creds && (
          <div className="mt-3 space-y-1">
            {[
              ["Phone Number ID", creds.phone_number_id],
              ["WABA ID", creds.waba_id],
              ["Número", creds.phone],
              ["Access Token", creds.access_token],
              ["Graph API Base", creds.graph_api_base],
              ["Send Endpoint", creds.send_endpoint],
            ].map(([k, v]) => (
              <div key={k} className="flex items-center justify-between gap-3 rounded-lg bg-surface-2 px-3 py-2">
                <div>
                  <div className="text-xs font-semibold text-muted">{k}</div>
                  <div className="break-all text-sm">{v || "—"}</div>
                </div>
                {v && <Copy value={v} />}
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

const SENDING_STATES: Record<SendingStatus, { label: string; color: string }> = {
  AVAILABLE: { label: "Envío disponible", color: "border-emerald-200 bg-emerald-50 text-emerald-800" },
  LIMITED: { label: "Envío limitado", color: "border-amber-200 bg-amber-50 text-amber-800" },
  BLOCKED: { label: "Envío bloqueado", color: "border-red-200 bg-red-50 text-red-800" },
};

const HEALTH_ENTITIES: Record<string, string> = {
  PHONE_NUMBER: "Número",
  WABA: "Cuenta de WhatsApp",
  BUSINESS: "Negocio",
  APP: "Aplicación",
  TEMPLATE: "Plantilla",
};

const HEALTH_ACTIONS: Record<number, string> = {
  141006: "El método de pago bloquea las conversaciones iniciadas por el negocio. Agrega o corrige el método de pago.",
  141010: "El negocio aún no está verificado. Completa la verificación en Meta.",
  141002: "Revisa el estado de aprobación de la plantilla.",
};

const PAYMENT_LABELS = {
  blocked: "Meta reporta un problema con el método de pago (#141006).",
  associated: "Meta confirma un método de pago asociado.",
  missing: "Meta no devolvió un método de pago asociado.",
  unknown: "Meta no permitió confirmar el método de pago.",
};

const NUMBER_IN_ACCOUNT_LABELS = {
  confirmed: "Meta confirma que el número pertenece a esta cuenta.",
  mismatch: "El número no coincide con esta cuenta de WhatsApp. Revisa los identificadores.",
  unknown: "Meta no permitió confirmar la asociación del número.",
};

const CHECK_GROUPS: Array<{ id: HealthCheck["group"]; label: string }> = [
  { id: "connection", label: "Conexión y número" },
  { id: "token", label: "Token y permisos" },
  { id: "webhook", label: "Webhook y suscripción" },
  { id: "account", label: "Cuenta y negocio" },
  { id: "health", label: "Salud de envío" },
];

const CHECK_STATE_STYLES: Record<HealthCheckState, { label: string; color: string }> = {
  ok: { label: "Correcto", color: "border-emerald-200 bg-emerald-50 text-emerald-800" },
  review: { label: "Revisar", color: "border-amber-200 bg-amber-50 text-amber-800" },
  blocked: { label: "Bloqueado", color: "border-red-200 bg-red-50 text-red-800" },
  unknown: { label: "Sin dato", color: "border-border bg-surface-2 text-muted" },
  info: { label: "Informativo", color: "border-border bg-surface-2 text-foreground" },
};

function Salud({ conn }: { conn: Conn }) {
  const [result, setResult] = useState<{ health: Awaited<ReturnType<typeof getHealth>>; fetchedAt: string } | null>(null);
  const [err, setErr] = useState("");
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    setErr("");
    try {
      setResult(await getJson(`/api/connections/${conn.id}/health`));
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setLoading(false);
    }
  }, [conn.id]);

  useEffect(() => {
    void load();
  }, [load]);

  const data = result?.health;
  const phone = data?.phone;
  const waba = data?.waba;
  const profile = data?.profile;
  const diagnosis = data?.diagnosis;
  const errors = [phone?.error, waba?.error, profile?.error]
    .filter((error): error is string => typeof error === "string");
  const sending: SendingHealth | undefined = phone?.health_status;
  const state = sending?.can_send_message && SENDING_STATES[sending.can_send_message];
  const entities = Array.isArray(sending?.entities) ? sending.entities : [];
  const checks: HealthCheck[] = Array.isArray(data?.checks) ? data.checks : [];
  const detectedType = typeof phone?.is_on_biz_app === "boolean"
    ? (phone.is_on_biz_app ? "Coexistencia" : "Dedicado")
    : null;

  return (
    <div className="space-y-4">
      <div className="card p-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="font-semibold">Estado de envío en WhatsApp</h2>
            {result && <p className="mt-1 text-xs text-muted">Consultado en Meta {formatDate(result.fetchedAt)}</p>}
          </div>
          <button onClick={load} disabled={loading} className="btn-ghost">
            <RefreshCw className={`size-4 ${loading ? "animate-spin" : ""}`} />
            {loading ? "Consultando…" : "Actualizar diagnóstico"}
          </button>
        </div>
        {err && <p role="alert" className="mt-3 text-sm text-red-600">{err}</p>}
        {result && (
          <>
            <div className="mt-3 flex flex-wrap gap-2">
              <span className={`badge ${state ? state.color : "border-border bg-surface-2 text-muted"}`}>
                {state ? state.label : "Estado de envío no disponible"}
              </span>
              <span className={`badge ${qualityColor(phone?.quality_rating)}`}>
                Calidad {qualityLabel(phone?.quality_rating)}
              </span>
            </div>
            {diagnosis && (
              <div className="mt-3">
                <Row label="Método de pago" value={PAYMENT_LABELS[diagnosis.payment]} />
                <Row label="Número en la cuenta" value={NUMBER_IN_ACCOUNT_LABELS[diagnosis.numberInAccount]} />
              </div>
            )}
            {entities.map((entity, index) => {
              const label = entity.entity_type && HEALTH_ENTITIES[entity.entity_type];
              if (!label) return null;
              const entityState = entity.can_send_message && SENDING_STATES[entity.can_send_message];
              const codes = Array.from(new Set(
                (Array.isArray(entity.errors) ? entity.errors : [])
                  .flatMap(({ error_code }) => typeof error_code === "number" ? [error_code] : [])
              ));
              return (
                <div key={`${entity.entity_type}-${index}`} className="mt-3 border-t border-border pt-3 text-sm">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-medium">{label}</span>
                    {entityState && <span className={`badge ${entityState.color}`}>{entityState.label}</span>}
                  </div>
                  {codes.map((code) => (
                    <p key={code} className="mt-1 text-muted">
                      #{code} · {HEALTH_ACTIONS[code] || "Consulta el detalle de este código en WhatsApp Manager."}
                    </p>
                  ))}
                </div>
              );
            })}
          </>
        )}
      </div>
      {result && checks.length > 0 && (
        <div className="card p-5">
          <div>
            <h2 className="font-semibold">Diagnóstico de la conexión</h2>
            <p className="mt-1 text-xs text-muted">
              Datos consultados directamente en Meta sobre el número, la cuenta, el token y el webhook.
            </p>
          </div>
          <div className="mt-3 space-y-4">
            {CHECK_GROUPS.map((group) => {
              const rows = checks.filter((check) => check.group === group.id);
              if (!rows.length) return null;
              return (
                <div key={group.id}>
                  <h3 className="text-xs font-semibold uppercase tracking-wide text-muted">
                    {group.label}
                  </h3>
                  <div className="mt-2 space-y-2">
                    {rows.map((check) => {
                      const style = CHECK_STATE_STYLES[check.state] || CHECK_STATE_STYLES.unknown;
                      return (
                        <div
                          key={check.id}
                          className="flex flex-wrap items-start justify-between gap-2 rounded-lg bg-surface-2 px-3 py-2"
                        >
                          <div className="min-w-0 flex-1">
                            <div className="text-sm font-medium">{check.label}</div>
                            <div className="mt-0.5 text-xs text-muted">{check.detail}</div>
                          </div>
                          <span className={`badge shrink-0 ${style.color}`}>{style.label}</span>
                        </div>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>
          {(data?.token?.note || data?.webhook?.note || data?.subscription?.note) && (
            <ul className="mt-3 list-disc space-y-1 pl-5 text-xs text-muted">
              {[data?.token?.note, data?.webhook?.note, data?.subscription?.note]
                .filter(Boolean)
                .map((note, index) => (
                  <li key={index}>{note}</li>
                ))}
            </ul>
          )}
        </div>
      )}
      {errors.length > 0 && (
        <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-800">
          <div className="font-semibold">Meta respondió con observaciones</div>
          <ul className="mt-1 list-disc space-y-1 pl-5 text-xs">
            {errors.map((e: string, i: number) => (
              <li key={i}>{e}</li>
            ))}
          </ul>
        </div>
      )}
    {result && <div className="grid gap-4 lg:grid-cols-2">
      <div className="card p-5">
        <h2 className="font-semibold">Número (Meta)</h2>
        <div className="mt-2">
          <Row label="Estado" value={phone?.status} />
          <Row label="Calidad" value={qualityLabel(phone?.quality_rating)} />
          <Row label="Nombre verificado" value={phone?.verified_name} />
          <Row label="Estado del nombre" value={phone?.name_status} />
          <Row label="Verificación de código" value={phone?.code_verification_status} />
          <Row label="Plataforma" value={phone?.platform_type} />
          <Row label="Modo de la cuenta" value={phone?.account_mode} />
          <Row label="Tipo detectado por Meta" value={detectedType} />
          <Row label="Límite del número" value={tierLabel(phone?.messaging_limit_tier)} />
          <Row label="Throughput" value={phone?.throughput?.level} />
          <Row label="PIN activo" value={phone?.is_pin_enabled == null ? null : phone?.is_pin_enabled ? "Sí" : "No"} />
          <Row label="Cuenta oficial" value={phone?.is_official_business_account == null ? null : phone?.is_official_business_account ? "Sí" : "No"} />
          <Row label="Onboarding" value={formatDate(phone?.last_onboarded_time)} />
        </div>
      </div>

      <div className="card p-5">
        <h2 className="font-semibold">WABA (Meta)</h2>
        <div className="mt-2">
          <Row label="Nombre" value={waba?.name} />
          <Row label="Moneda" value={waba?.currency} />
          <Row label="Zona horaria" value={waba?.timezone_id} />
          <Row label="Namespace de plantillas" value={waba?.message_template_namespace} />
          <Row label="Límite de mensajería" value={typeof waba?.whatsapp_business_manager_messaging_limit === "string"
            ? tierLabel(waba.whatsapp_business_manager_messaging_limit)
            : waba?.whatsapp_business_manager_messaging_limit} />
          <Row label="Revisión de cuenta" value={waba?.account_review_status} />
          <Row label="Verificación de empresa" value={waba?.business_verification_status} />
          <Row label="Propiedad de la cuenta" value={waba?.ownership_type} />
        </div>
        <h3 className="mt-4 font-semibold">Perfil del negocio</h3>
        <div className="mt-2">
          <Row label="Información" value={String(profile?.about ?? "") || null} />
          <Row label="Descripción" value={String(profile?.description ?? "") || null} />
          <Row label="Dirección" value={String(profile?.address ?? "") || null} />
          <Row label="Email" value={String(profile?.email ?? "") || null} />
          <Row label="Sitio web" value={Array.isArray(profile?.websites) ? profile.websites.join(", ") : null} />
          <Row label="Categoría" value={String(profile?.vertical ?? "") || null} />
        </div>
      </div>
    </div>}
    </div>
  );
}

function PlantillasTab({ id, readOnly }: { id: string; readOnly: boolean }) {
  const [rows, setRows] = useState<any[]>([]);
  const [msg, setMsg] = useState("Cargando…");
  const [busy, setBusy] = useState<string | null>(null);
  const [filter, setFilter] = useState<string>("all");

  const load = useCallback(async () => {
    try {
      const j = await getJson(`/api/connections/${id}/templates`);
      setRows(
        [...(j.data || [])].sort((a, b) =>
          a.name === b.name ? a.language.localeCompare(b.language) : a.name.localeCompare(b.name)
        )
      );
      setMsg(
        j.synced
          ? ""
          : `Mostrando cache: ${j.error || "no se pudo sincronizar con Meta."}`
      );
    } catch (e) {
      setMsg((e as Error).message);
    }
  }, [id]);

  useEffect(() => {
    load();
  }, [load]);

  async function remove(t: any) {
    if (!window.confirm(`¿Eliminar la plantilla "${t.name}" (${t.language}) en Meta? Es definitivo.`)) return;
    setBusy(t.id);
    setMsg("");
    try {
      await getJson(
        `/api/connections/${id}/templates/${encodeURIComponent(t.name)}?language=${encodeURIComponent(t.language)}`,
        { method: "DELETE" }
      );
      await load();
    } catch (e) {
      setMsg((e as Error).message);
    } finally {
      setBusy(null);
    }
  }

  const statuses = Array.from(new Set(rows.map((r) => r.status).filter(Boolean)));
  const counts = rows.reduce<Record<string, number>>((acc, r) => {
    const k = r.status || "UNKNOWN";
    acc[k] = (acc[k] || 0) + 1;
    return acc;
  }, {});
  const visible = filter === "all" ? rows : rows.filter((r) => (r.status || "UNKNOWN") === filter);

  return (
    <div className="card p-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="font-semibold">Plantillas</h2>
        <div className="flex items-center gap-2">
          <span className="text-xs text-muted">{rows.length} en total</span>
          <button onClick={load} className="btn-ghost">Actualizar</button>
        </div>
      </div>

      <div className="mt-3 flex flex-wrap gap-2">
        <button
          onClick={() => setFilter("all")}
          className={`rounded-full px-3 py-1 text-xs font-semibold ${
            filter === "all" ? "bg-foreground text-background" : "bg-surface-2 text-muted"
          }`}
        >
          Todas ({rows.length})
        </button>
        {statuses.map((s) => (
          <button
            key={s}
            onClick={() => setFilter(s)}
            className={`rounded-full px-3 py-1 text-xs font-semibold ${
              filter === s ? "bg-foreground text-background" : "bg-surface-2 text-muted"
            }`}
          >
            {templateStatusLabel(s)} ({counts[s] || 0})
          </button>
        ))}
      </div>

      {msg && <p className="mt-2 text-sm text-muted">{msg}</p>}
      <div className="mt-3 divide-y divide-border">
        {visible.map((t) => (
          <div key={t.id} className="flex flex-wrap items-center justify-between gap-2 py-3">
            <div>
              <div className="font-medium">{t.name}</div>
              <div className="text-xs text-muted">{t.language} · {t.category}</div>
              {t.rejectedReason && <div className="mt-1 text-xs text-red-600">{t.rejectedReason}</div>}
            </div>
            <div className="flex items-center gap-2">
              <span className={`badge ${templateStatusColor(t.status)}`}>{templateStatusLabel(t.status)}</span>
              {t.qualityScore && <span className={`badge ${qualityColor(t.qualityScore)}`}>{t.qualityScore}</span>}
              {!readOnly && (
                <button
                  onClick={() => remove(t)}
                  disabled={busy === t.id}
                  className="text-xs font-semibold text-red-600 hover:underline disabled:opacity-50"
                >
                  {busy === t.id ? "Eliminando…" : "Eliminar"}
                </button>
              )}
            </div>
          </div>
        ))}
        {visible.length === 0 && !msg && <p className="py-3 text-sm text-muted">Sin plantillas con ese filtro.</p>}
      </div>
    </div>
  );
}

function Webhook({
  conn,
  onChange,
  readOnly,
}: {
  conn: Conn;
  onChange: () => void;
  readOnly: boolean;
}) {
  const [url, setUrl] = useState(conn.webhookUrl || "");
  const [token, setToken] = useState("");
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState<string | null>(null);
  const [hasSecret, setHasSecret] = useState(conn.hasWebhookSecret);
  const [shownSecret, setShownSecret] = useState("");

  const [inboundMode, setInboundMode] = useState(conn.inboundMode || "direct");
  const [forwardUrl, setForwardUrl] = useState(conn.inboundForwardUrl || "");
  const [inboundMsg, setInboundMsg] = useState("");
  const [hasInboundSecret, setHasInboundSecret] = useState(conn.hasInboundSecret);
  const [inboundSecret, setInboundSecret] = useState("");

  useEffect(() => {
    if (!conn.canEditWebhook) return;
    getJson(`/api/connections/${conn.id}/inbound`)
      .then((j) => {
        setInboundMode(j.mode || "direct");
        setForwardUrl(j.forward_url || "");
        setHasInboundSecret(!!j.hasSecret);
      })
      .catch(() => {});
  }, [conn.id, conn.canEditWebhook]);

  async function post(body: Record<string, unknown>) {
    const j = await getJson(`/api/connections/${conn.id}/webhook`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    if (typeof j.hasSecret === "boolean") setHasSecret(j.hasSecret);
    if (j.secret) setShownSecret(j.secret);
    onChange();
    return j;
  }

  async function save(e: React.FormEvent) {
    e.preventDefault();
    setBusy("save");
    setMsg("");
    try {
      const j = await post({ url, verify_token: token, secret: "keep" });
      setMsg(j.note || "Webhook aplicado.");
      setToken("");
    } catch (e) {
      setMsg(`Error: ${(e as Error).message}`);
    } finally {
      setBusy(null);
    }
  }

  async function secretAction(action: "add" | "rotate" | "remove") {
    setBusy(action);
    setMsg("");
    setShownSecret("");
    try {
      await post({ url: conn.webhookUrl, verify_token: token, secret: action });
      setMsg(action === "remove" ? "Secreto eliminado." : "Secreto actualizado. Cópialo ahora: no se vuelve a mostrar.");
    } catch (e) {
      setMsg(`Error: ${(e as Error).message}`);
    } finally {
      setBusy(null);
    }
  }

  async function clearWebhook() {
    if (!window.confirm("¿Quitar el webhook de este número en Meta?")) return;
    setBusy("clear");
    setMsg("");
    try {
      await post({ clear: true });
      setUrl("");
      setShownSecret("");
      setHasSecret(false);
      setMsg("Webhook eliminado.");
    } catch (e) {
      setMsg(`Error: ${(e as Error).message}`);
    } finally {
      setBusy(null);
    }
  }

  async function test() {
    setBusy("test");
    setMsg("");
    try {
      const j = await getJson(`/api/connections/${conn.id}/webhook/test`, { method: "POST" });
      setMsg(`Ping: ${j.statusCode ?? "sin respuesta"} en ${j.latencyMs}ms. ${j.note || ""}`);
    } catch (e) {
      setMsg(`Error: ${(e as Error).message}`);
    } finally {
      setBusy(null);
    }
  }

  async function saveInbound(e: React.FormEvent) {
    e.preventDefault();
    setBusy("inbound");
    setInboundMsg("");
    try {
      const j = await getJson(`/api/connections/${conn.id}/inbound`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ mode: inboundMode, forward_url: forwardUrl }),
      });
      if (j.secret) setInboundSecret(j.secret);
      setHasInboundSecret(!!j.hasSecret);
      setInboundMsg("Modo de entrada actualizado.");
      onChange();
    } catch (e) {
      setInboundMsg(`Error: ${(e as Error).message}`);
    } finally {
      setBusy(null);
    }
  }

  async function rotateInbound() {
    setBusy("inbound-rotate");
    setInboundMsg("");
    setInboundSecret("");
    try {
      const j = await getJson(`/api/connections/${conn.id}/inbound`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ mode: inboundMode, forward_url: forwardUrl, rotate_secret: true }),
      });
      if (j.secret) setInboundSecret(j.secret);
      setHasInboundSecret(!!j.hasSecret);
      setInboundMsg("Secreto de reenvío rotado. Cópialo ahora: no se vuelve a mostrar.");
    } catch (e) {
      setInboundMsg(`Error: ${(e as Error).message}`);
    } finally {
      setBusy(null);
    }
  }

  if (readOnly || !conn.canEditWebhook) {
    return (
      <div className="card p-5">
        <h2 className="font-semibold">Webhook</h2>
        <p className="mt-1 text-xs text-muted">
          {!conn.canEditWebhook
            ? "El webhook se configura durante el registro. Para cambiarlo, usa Reconectar."
            : "Modo lectura: solo el cliente dueño de la conexión puede cambiar el webhook o el modo de entrada."}
        </p>
        <div className="mt-2">
          <Row label="Webhook" value={conn.webhookUrl || "sin definir"} />
          <Row label="Secreto cx_secret" value={hasSecret ? "configurado" : "sin configurar"} />
          {conn.canEditWebhook && <Row label="Inbound" value={inboundMode} />}
        </div>
        {!conn.canEditWebhook && !readOnly && (
          <div className="mt-3 flex flex-wrap items-center gap-3">
            <button onClick={test} disabled={!!busy || !conn.webhookUrl} className="btn-ghost">
              {busy === "test" ? "Probando…" : "Probar webhook"}
            </button>
            {msg && <span className="text-sm text-muted">{msg}</span>}
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="grid gap-4 lg:grid-cols-2">
        <form onSubmit={save} className="card space-y-3 p-5">
          <h2 className="font-semibold">Aplicar webhook</h2>
          <div>
            <label className="label">Webhook URL</label>
            <input className="input" value={url} onChange={(e) => setUrl(e.target.value)} placeholder="https://tu-panel.com/..." />
          </div>
          <div>
            <label className="label">Verify Token (vacío = reusar el guardado)</label>
            <input className="input" value={token} onChange={(e) => setToken(e.target.value)} placeholder="mínimo 8 caracteres" />
          </div>
          {msg && <p className="text-sm text-muted">{msg}</p>}
          <button disabled={!!busy} className="btn-primary w-full">
            {busy === "save" ? "Guardando…" : "Guardar webhook"}
          </button>
        </form>

        <div className="card p-5">
          <h2 className="font-semibold">Estado actual</h2>
          <div className="mt-2">
            <Row label="Webhook" value={conn.webhookUrl || "sin definir"} />
            <Row label="Secreto cx_secret" value={hasSecret ? "configurado" : "sin configurar"} />
            <Row label="Inbound" value={inboundMode} />
          </div>
          {shownSecret && (
            <div className="mt-3 rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs">
              <div className="font-semibold text-amber-800">Copia este secreto ahora</div>
              <div className="mt-1 break-all font-mono text-amber-900">{shownSecret}</div>
              <div className="mt-2 flex items-center gap-3">
                <Copy value={shownSecret} />
                <span className="text-amber-700">No se volverá a mostrar.</span>
              </div>
            </div>
          )}
          <div className="mt-3 flex flex-wrap gap-2">
            <button onClick={test} disabled={!!busy || !conn.webhookUrl} className="btn-ghost">
              {busy === "test" ? "Probando…" : "Probar webhook"}
            </button>
            {hasSecret ? (
              <>
                <button onClick={() => secretAction("rotate")} disabled={!!busy} className="btn-ghost">
                  Rotar secreto
                </button>
                <button onClick={() => secretAction("remove")} disabled={!!busy} className="btn-ghost text-red-600">
                  Quitar secreto
                </button>
              </>
            ) : (
              <button onClick={() => secretAction("add")} disabled={!!busy || !conn.webhookUrl} className="btn-ghost">
                Añadir secreto
              </button>
            )}
            {conn.webhookUrl && (
              <button onClick={clearWebhook} disabled={!!busy} className="btn-ghost text-red-600">
                Quitar webhook
              </button>
            )}
          </div>
          <p className="mt-3 text-xs text-muted">
            El secreto se añade como <code>?cx_secret=…</code> a la URL. La prueba comprueba que el endpoint responda al desafío del webhook.
          </p>
        </div>
      </div>

      <form onSubmit={saveInbound} className="card space-y-3 p-5">
        <h2 className="font-semibold">Modo de entrada (inbound)</h2>
        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <label className="label">Modo</label>
            <select className="input" value={inboundMode} onChange={(e) => setInboundMode(e.target.value)}>
              <option value="direct">Directo (Meta entrega a tu URL)</option>
              <option value="managed">Gestionado (reenvío)</option>
            </select>
          </div>
          {inboundMode === "managed" && (
            <div>
              <label className="label">forward_url</label>
              <input
                className="input"
                value={forwardUrl}
                onChange={(e) => setForwardUrl(e.target.value)}
                placeholder="https://tu-panel.com/inbound"
              />
            </div>
          )}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button disabled={!!busy} className="btn-primary">
            {busy === "inbound" ? "Guardando…" : "Guardar modo"}
          </button>
          {inboundMode === "managed" && (
            <button type="button" onClick={rotateInbound} disabled={!!busy} className="btn-ghost">
              {busy === "inbound-rotate" ? "Rotando…" : "Rotar secreto de reenvío"}
            </button>
          )}
          <span className="text-xs text-muted">
            {inboundMode === "managed" && (hasInboundSecret ? "Secreto de reenvío configurado." : "Sin secreto de reenvío.")}
          </span>
        </div>
        {inboundSecret && (
          <div className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs">
            <div className="font-semibold text-amber-800">Copia este secreto de reenvío ahora</div>
            <div className="mt-1 break-all font-mono text-amber-900">{inboundSecret}</div>
            <div className="mt-2">
              <Copy value={inboundSecret} />
            </div>
          </div>
        )}
        {inboundMsg && <p className="text-sm text-muted">{inboundMsg}</p>}
      </form>
    </div>
  );
}

function Historial({ id }: { id: string }) {
  const [rows, setRows] = useState<any[]>([]);
  const [msg, setMsg] = useState("Cargando…");

  useEffect(() => {
    getJson(`/api/connections/${id}/events`)
      .then((j) => {
        setRows(j.data || []);
        setMsg("");
      })
      .catch((e) => setMsg((e as Error).message));
  }, [id]);

  return (
    <div className="card p-5">
      <h2 className="font-semibold">Historial</h2>
      {msg && <p className="mt-2 text-sm text-muted">{msg}</p>}
      <div className="mt-3 space-y-3">
        {rows.map((e) => (
          <div key={e.id} className="flex gap-3">
            <div className="mt-1 h-2 w-2 shrink-0 rounded-full bg-emerald-500" />
            <div>
              <div className="text-sm font-medium">{e.type}</div>
              <div className="text-xs text-muted">{e.summary}</div>
              <div className="text-xs text-muted">{formatDate(e.occurredAt)}</div>
            </div>
          </div>
        ))}
        {rows.length === 0 && !msg && <p className="text-sm text-muted">Sin eventos.</p>}
      </div>
    </div>
  );
}
