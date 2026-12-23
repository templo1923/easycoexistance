"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { ArrowLeftRight, RefreshCw } from "lucide-react";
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
import type { CompareRow, CompareStatus } from "@/lib/compare";

type Conn = {
  id: string;
  externalRef: string;
  provider?: string;
  connectionType?: string;
  easyConnectionId: string | null;
  openbspAddress?: string | null;
  openbspService?: string | null;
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

const TABS = ["Resumen", "Salud", "Validación", "Plantillas", "Webhook", "Historial"] as const;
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
      setNotice(
        conn?.provider === "openbsp"
          ? "Datos sincronizados con OpenBSP y Meta."
          : "Datos sincronizados con Meta y EasyCoexistence."
      );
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
      if (j.provider !== "openbsp") {
        window.location.href = j.url;
        return;
      }
      const width = 480;
      const height = 660;
      const left = Math.max(0, Math.round(window.screen.width / 2 - width / 2));
      const top = Math.max(0, Math.round(window.screen.height / 2 - height / 2));
      const popup = window.open(
        j.url,
        "OpenBSPReconnect",
        `width=${width},height=${height},top=${top},left=${left},toolbar=no,menubar=no,scrollbars=yes,resizable=no,location=no,status=no`
      );
      if (!popup) throw new Error("Permite las ventanas emergentes del navegador para reconectar con OpenBSP.");
      for (let attempt = 0; attempt < 300; attempt += 1) {
        await new Promise((resolve) => setTimeout(resolve, 2000));
        const statusRes = await fetch(
          `/api/connect/finalize?session=${encodeURIComponent(j.sessionId)}&provider=openbsp`,
          { cache: "no-store" }
        );
        const status = await statusRes.json().catch(() => ({}));
        if (status.connectionId) {
          if (!popup.closed) popup.close();
          await load();
          setNotice("Conexión actualizada con OpenBSP.");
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
    const isOpenBsp = conn?.provider === "openbsp";
    if (
      !window.confirm(
        isOpenBsp
          ? "¿Eliminar esta conexión del panel? La cuenta en OpenBSP no se modifica. Esta acción no se puede deshacer."
          : "¿Eliminar este número del panel? También se intentará eliminar en EasyCoexistence. Meta no se modifica. Esta acción no se puede deshacer."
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
          <span
            className={`badge ${
              conn.provider === "openbsp"
                ? "border-violet-200 bg-violet-50 text-violet-700"
                : "border-sky-200 bg-sky-50 text-sky-700"
            }`}
          >
            {conn.provider === "openbsp" ? "OpenBSP" : "EasyCoexistence"}
          </span>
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
        {tab === "Salud" && <Salud conn={conn} />}
        {tab === "Validación" && <Validacion conn={conn} />}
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
          {conn.provider === "openbsp" ? (
            <>
              <Row label="OpenBSP address" value={conn.openbspAddress} />
              <Row label="OpenBSP service" value={conn.openbspService} />
              <Row label="Tipo" value={conn.connectionType} />
            </>
          ) : (
            <Row label="Connection ID" value={conn.easyConnectionId} />
          )}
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
          {conn.provider !== "openbsp" && <Row label="Inbound" value={conn.inboundMode} />}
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

function Salud({ conn }: { conn: Conn }) {
  const [data, setData] = useState<any>(null);
  const [err, setErr] = useState("");
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    getJson(`/api/connections/${conn.id}/health`)
      .then((j) => setData(j.health))
      .catch((e) => setErr((e as Error).message))
      .finally(() => setLoading(false));
  }, [conn.id]);

  if (loading) return <p className="text-sm text-muted">Consultando Meta…</p>;
  if (err) return <div className="card p-5 text-sm text-red-600">{err}</div>;

  const phone = data?.phone || {};
  const waba = data?.waba || {};
  const rawProfile = data?.profile || {};
  const profile = Array.isArray(rawProfile.data) ? rawProfile.data[0] || {} : rawProfile;
  const errors = [phone.error, waba.error, profile.error].filter(Boolean);

  return (
    <div className="space-y-4">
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
    <div className="grid gap-4 lg:grid-cols-2">
      <div className="card p-5">
        <h2 className="font-semibold">Número (Meta)</h2>
        <div className="mt-2">
          <Row label="Estado" value={phone.status} />
          <Row label="Calidad" value={qualityLabel(phone.quality_rating)} />
          <Row label="Nombre verificado" value={phone.verified_name} />
          <Row label="name_status" value={phone.name_status} />
          <Row label="Verificación de código" value={phone.code_verification_status} />
          <Row label="platform_type" value={phone.platform_type} />
          <Row label="account_mode" value={phone.account_mode} />
          <Row label="Límite" value={tierLabel(phone.messaging_limit_tier)} />
          <Row label="Throughput" value={phone.throughput?.level} />
          <Row label="PIN activo" value={phone.is_pin_enabled ? "Sí" : "No"} />
          <Row label="Cuenta oficial" value={phone.is_official_business_account ? "Sí" : "No"} />
          <Row label="Puede enviar" value={phone.health_status?.can_send_message} />
          <Row label="Onboarding" value={formatDate(phone.last_onboarded_time)} />
        </div>
      </div>

      <div className="card p-5">
        <h2 className="font-semibold">WABA (Meta)</h2>
        <div className="mt-2">
          <Row label="Nombre" value={waba.name} />
          <Row label="Moneda" value={waba.currency} />
          <Row label="Zona horaria" value={waba.timezone_id} />
          <Row label="Namespace de plantillas" value={waba.message_template_namespace} />
          <Row label="Revisión de cuenta" value={waba.account_review_status} />
          <Row label="Verificación de empresa" value={waba.business_verification_status} />
          <Row label="ownership_type" value={waba.ownership_type} />
          <Row label="Negocio" value={waba.on_behalf_of_business_info?.name} />
          <Row label="ID del negocio" value={waba.on_behalf_of_business_info?.id} />
        </div>
        <h3 className="mt-4 font-semibold">Perfil del negocio</h3>
        <div className="mt-2">
          <Row label="about" value={profile.about} />
          <Row label="Descripción" value={profile.description} />
          <Row label="Email" value={profile.email} />
          <Row label="Sitio web" value={Array.isArray(profile.websites) ? profile.websites.join(", ") : profile.websites} />
          <Row label="Categoría" value={profile.vertical} />
        </div>
      </div>
    </div>
    </div>
  );
}

type CompareResponse = {
  fetchedAt: string;
  easy: any;
  meta: any;
  metaAvailable: boolean;
  comparison: CompareRow[];
  errors: Record<string, string>;
};

const COMPARE_BADGES: Record<CompareStatus, string> = {
  match: "border-emerald-200 bg-emerald-50 text-emerald-700",
  diff: "border-amber-200 bg-amber-50 text-amber-700",
  easy_only: "border-sky-200 bg-sky-50 text-sky-700",
  meta_only: "border-violet-200 bg-violet-50 text-violet-700",
  unavailable: "border-border bg-surface-2 text-muted",
};

const COMPARE_LABELS: Record<CompareStatus, string> = {
  match: "Coincide",
  diff: "Difiere",
  easy_only: "Solo Easy",
  meta_only: "Solo Meta",
  unavailable: "Sin dato",
};

function compareValue(value: unknown) {
  if (value === null || value === undefined || value === "") return "—";
  if (typeof value === "boolean") return value ? "Sí" : "No";
  if (typeof value === "object") return JSON.stringify(value);
  return String(value);
}

function Validacion({ conn }: { conn: Conn }) {
  const [data, setData] = useState<CompareResponse | null>(null);
  const [err, setErr] = useState("");
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    setErr("");
    try {
      const j = await getJson(`/api/connections/${conn.id}/compare`);
      setData(j);
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setLoading(false);
    }
  }, [conn.id]);

  useEffect(() => {
    load();
  }, [load]);

  const summary = (data?.comparison || []).reduce<Record<string, number>>((acc, row) => {
    acc[row.status] = (acc[row.status] || 0) + 1;
    return acc;
  }, {});
  const errors = Object.entries(data?.errors || {});
  const isOpenBsp = conn.provider === "openbsp";
  const providerLabel = isOpenBsp ? "OpenBSP" : "EasyCoexistence";
  const providerShort = isOpenBsp ? "OpenBSP" : "Easy";
  const compareLabel = (status: CompareStatus) =>
    status === "easy_only" ? `Solo ${providerShort}` : COMPARE_LABELS[status];

  return (
    <div className="space-y-4">
      <div className="card p-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="flex items-center gap-2 font-semibold">
              <ArrowLeftRight className="size-4 text-accent" />
              Validación {providerShort} vs Meta
            </h2>
            <p className="mt-1 text-sm text-muted">
              Consulta real a {providerLabel} y a Meta con el token del número. No muestra tokens.
            </p>
            {data && (
              <p className="mt-1 text-xs text-muted">Última consulta: {formatDate(data.fetchedAt)}</p>
            )}
          </div>
          <div className="flex items-center gap-2">
            <button onClick={load} disabled={loading} className="btn-ghost">
              <RefreshCw className={`size-4 ${loading ? "animate-spin" : ""}`} />
              {loading ? "Consultando..." : "Consultar ahora"}
            </button>
            {data && <Copy value={JSON.stringify(data, null, 2)} />}
          </div>
        </div>

        {err && <p className="mt-3 text-sm text-red-600">{err}</p>}

        {data && (
          <div className="mt-4 flex flex-wrap gap-2">
            <span className="badge border-emerald-200 bg-emerald-50 text-emerald-700">
              Coinciden {summary.match || 0}
            </span>
            <span className="badge border-amber-200 bg-amber-50 text-amber-700">
              Difieren {summary.diff || 0}
            </span>
            <span className="badge border-sky-200 bg-sky-50 text-sky-700">
              Solo {providerShort} {summary.easy_only || 0}
            </span>
            <span className="badge border-violet-200 bg-violet-50 text-violet-700">
              Solo Meta {summary.meta_only || 0}
            </span>
            <span className="badge border-border bg-surface-2 text-muted">
              Sin dato {summary.unavailable || 0}
            </span>
          </div>
        )}
      </div>

      {data && !data.metaAvailable && (
        <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-800">
          Meta no se pudo consultar: {data.errors.meta || "sin token o sin IDs"}.
          {!conn.tokenReady && " Reconecta el número para obtener un token válido."}
        </div>
      )}

      {errors.length > 0 && (
        <div className="card p-5">
          <h3 className="text-sm font-semibold">Errores de la consulta</h3>
          <div className="mt-2 space-y-1 text-xs text-muted">
            {errors.map(([key, value]) => (
              <div key={key}>
                <span className="font-mono">{key}</span>: {value}
              </div>
            ))}
          </div>
        </div>
      )}

      {data && (
        <div className="card overflow-x-auto">
          <table className="w-full min-w-[720px] text-sm">
            <thead>
              <tr className="border-b border-border text-left text-[11px] uppercase tracking-wider text-muted">
                <th className="px-4 py-3 font-semibold">Campo</th>
                <th className="px-4 py-3 font-semibold">{providerLabel}</th>
                <th className="px-4 py-3 font-semibold">Meta Graph API</th>
                <th className="px-4 py-3 text-right font-semibold">Comparación</th>
              </tr>
            </thead>
            <tbody>
              {data.comparison.map((row) => (
                <tr
                  key={row.key}
                  className={`border-b border-border last:border-0 ${
                    row.status === "diff" ? "bg-amber-50/60" : ""
                  }`}
                >
                  <td className="px-4 py-2.5">
                    <div className="font-medium">{row.label}</div>
                    {row.note && <div className="mt-0.5 text-[11px] text-muted">{row.note}</div>}
                  </td>
                  <td className="break-all px-4 py-2.5">{compareValue(row.easy)}</td>
                  <td className="break-all px-4 py-2.5">{compareValue(row.meta)}</td>
                  <td className="px-4 py-2.5 text-right">
                    <span className={`badge ${COMPARE_BADGES[row.status]}`}>
                      {compareLabel(row.status)}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {data && (
        <details className="card p-5">
          <summary className="cursor-pointer text-sm font-semibold">Ver JSON crudo</summary>
          <pre className="mt-3 max-h-96 overflow-auto rounded-lg bg-surface-2 p-3 text-xs">
            {JSON.stringify({ easy: data.easy, meta: data.meta, errors: data.errors }, null, 2)}
          </pre>
        </details>
      )}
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
    if (conn.provider === "openbsp") return;
    getJson(`/api/connections/${conn.id}/inbound`)
      .then((j) => {
        setInboundMode(j.mode || "direct");
        setForwardUrl(j.forward_url || "");
        setHasInboundSecret(!!j.hasSecret);
      })
      .catch(() => {});
  }, [conn.id, conn.provider]);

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

  if (readOnly || conn.provider === "openbsp") {
    return (
      <div className="card p-5">
        <h2 className="font-semibold">Webhook</h2>
        <p className="mt-1 text-xs text-muted">
          {conn.provider === "openbsp"
            ? "OpenBSP configuró el webhook al conectar con el token de onboarding. Para cambiarlo, usa Reconectar."
            : "Modo lectura: solo el cliente dueño de la conexión puede cambiar el webhook o el modo de entrada."}
        </p>
        <div className="mt-2">
          <Row label="Webhook" value={conn.webhookUrl || "sin definir"} />
          <Row label="Secreto cx_secret" value={hasSecret ? "configurado" : "sin configurar"} />
          {conn.provider !== "openbsp" && <Row label="Inbound" value={inboundMode} />}
        </div>
        {conn.provider === "openbsp" && !readOnly && (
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
            El secreto se añade como <code>?cx_secret=…</code> a la URL. EasyCoexistence no ofrece API de
            entregas: solo podemos hacer un ping. Meta firma con el secreto de EasyCoexistence.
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
              <option value="managed">Gestionado (EasyCoexistence reenvía)</option>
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
