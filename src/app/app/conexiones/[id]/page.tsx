"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import {
  qualityColor,
  qualityLabel,
  statusColor,
  statusLabel,
  tierLabel,
  sendingLabel,
  blockCodeLabel,
  formatDate,
} from "@/lib/format";

type Conn = {
  id: string;
  externalRef: string;
  easyConnectionId: string;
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
  connectedAt: string | null;
  lastSyncedAt: string | null;
};

const TABS = ["Resumen", "Salud", "Plantillas", "Webhook", "Historial"] as const;
type Tab = (typeof TABS)[number];

async function getJson(url: string, init?: RequestInit) {
  const r = await fetch(url, init);
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j.error || `Error ${r.status}`);
  return j;
}

function Row({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div className="flex items-start justify-between gap-4 border-b border-slate-100 py-2 last:border-0">
      <span className="text-sm text-slate-500">{label}</span>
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
  const [conn, setConn] = useState<Conn | null>(null);
  const [tab, setTab] = useState<Tab>("Resumen");
  const [error, setError] = useState("");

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

  if (error) return <p className="text-sm text-red-600">{error}</p>;
  if (!conn) return <p className="text-sm text-slate-500">Cargando…</p>;

  return (
    <div className="mx-auto max-w-5xl">
      <Link href="/app/conexiones" className="text-sm text-slate-500 hover:underline">← Conexiones</Link>

      <div className="mt-3 flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold">{conn.displayName || "Sin nombre"}</h1>
          <p className="text-sm text-slate-500">{conn.phone || "—"} · {conn.externalRef}</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <span className={`badge ${statusColor(conn.status)}`}>{statusLabel(conn.status)}</span>
          <span className={`badge ${qualityColor(conn.qualityRating)}`}>Calidad: {qualityLabel(conn.qualityRating)}</span>
          {!conn.tokenReady && <span className="badge border-amber-200 bg-amber-50 text-amber-700">Sin token</span>}
        </div>
      </div>

      <div className="mt-5 flex gap-1 overflow-x-auto border-b border-slate-200">
        {TABS.map((t) => (
          <button
            key={t}
            onClick={() => setTab(t)}
            className={`whitespace-nowrap px-4 py-2 text-sm font-semibold ${
              tab === t ? "border-b-2 border-emerald-600 text-emerald-700" : "text-slate-500 hover:text-slate-800"
            }`}
          >
            {t}
          </button>
        ))}
      </div>

      <div className="mt-5">
        {tab === "Resumen" && <Resumen conn={conn} />}
        {tab === "Salud" && <Salud conn={conn} />}
        {tab === "Plantillas" && <PlantillasTab id={conn.id} />}
        {tab === "Webhook" && <Webhook conn={conn} onChange={load} />}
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
          <Row label="Connection ID" value={conn.easyConnectionId} />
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
          <Row label="Inbound" value={conn.inboundMode} />
          <Row label="Conectado" value={formatDate(conn.connectedAt)} />
          <Row label="Última sync" value={formatDate(conn.lastSyncedAt)} />
        </div>
      </div>

      <div className="card p-5 lg:col-span-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-semibold">Credenciales para tu otro panel</h2>
          <button onClick={reveal} className="btn-ghost">Mostrar credenciales</button>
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
              <div key={k} className="flex items-center justify-between gap-3 rounded-lg bg-slate-50 px-3 py-2">
                <div>
                  <div className="text-xs font-semibold text-slate-500">{k}</div>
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

  if (loading) return <p className="text-sm text-slate-500">Consultando Meta…</p>;
  if (err) return <div className="card p-5 text-sm text-red-600">{err}</div>;

  const phone = data?.phone || {};
  const waba = data?.waba || {};
  const profile = data?.profile || {};

  return (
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
          <Row label="Portafolio" value={phone.owner_business_info?.name} />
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
  );
}

function PlantillasTab({ id }: { id: string }) {
  const [rows, setRows] = useState<any[]>([]);
  const [msg, setMsg] = useState("Cargando…");
  const [busy, setBusy] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const j = await getJson(`/api/connections/${id}/templates`);
      setRows(
        [...(j.data || [])].sort((a, b) =>
          a.name === b.name ? a.language.localeCompare(b.language) : a.name.localeCompare(b.name)
        )
      );
      setMsg(j.synced ? "" : "Mostrando cache: no se pudo sincronizar con Meta.");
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

  return (
    <div className="card p-5">
      <div className="flex items-center justify-between">
        <h2 className="font-semibold">Plantillas</h2>
        <span className="text-xs text-slate-500">{rows.length} en total</span>
      </div>
      {msg && <p className="mt-2 text-sm text-slate-500">{msg}</p>}
      <div className="mt-3 divide-y divide-slate-100">
        {rows.map((t) => (
          <div key={t.id} className="flex flex-wrap items-center justify-between gap-2 py-3">
            <div>
              <div className="font-medium">{t.name}</div>
              <div className="text-xs text-slate-500">{t.language} · {t.category}</div>
            </div>
            <div className="flex items-center gap-2">
              <span className="badge border-slate-200 bg-slate-50 text-slate-600">{t.status || "—"}</span>
              {t.qualityScore && <span className={`badge ${qualityColor(t.qualityScore)}`}>{t.qualityScore}</span>}
              <button
                onClick={() => remove(t)}
                disabled={busy === t.id}
                className="text-xs font-semibold text-red-600 hover:underline disabled:opacity-50"
              >
                {busy === t.id ? "Eliminando…" : "Eliminar"}
              </button>
            </div>
          </div>
        ))}
        {rows.length === 0 && !msg && <p className="py-3 text-sm text-slate-500">Sin plantillas.</p>}
      </div>
    </div>
  );
}

function Webhook({ conn, onChange }: { conn: Conn; onChange: () => void }) {
  const [url, setUrl] = useState(conn.webhookUrl || "");
  const [token, setToken] = useState("");
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState(false);

  async function save(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setMsg("");
    try {
      const j = await getJson(`/api/connections/${conn.id}/webhook`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ url, verify_token: token }),
      });
      setMsg(j.note || "Webhook aplicado.");
      onChange();
    } catch (e) {
      setMsg(`Error: ${(e as Error).message}`);
    } finally {
      setBusy(false);
    }
  }

  async function test() {
    setBusy(true);
    setMsg("");
    try {
      const j = await getJson(`/api/connections/${conn.id}/webhook/test`, { method: "POST" });
      setMsg(`Ping: ${j.statusCode ?? "sin respuesta"} en ${j.latencyMs}ms. ${j.note || ""}`);
    } catch (e) {
      setMsg(`Error: ${(e as Error).message}`);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <form onSubmit={save} className="card space-y-3 p-5">
        <h2 className="font-semibold">Aplicar webhook</h2>
        <div>
          <label className="label">Webhook URL</label>
          <input className="input" value={url} onChange={(e) => setUrl(e.target.value)} placeholder="https://tu-panel.com/..." />
        </div>
        <div>
          <label className="label">Verify Token (déjalo vacío para reusar el guardado)</label>
          <input className="input" value={token} onChange={(e) => setToken(e.target.value)} placeholder="mínimo 8 caracteres" />
        </div>
        {msg && <p className="text-sm text-slate-600">{msg}</p>}
        <button disabled={busy} className="btn-primary w-full">Guardar webhook</button>
      </form>

      <div className="card p-5">
        <h2 className="font-semibold">Estado actual</h2>
        <div className="mt-2">
          <Row label="Webhook" value={conn.webhookUrl || "sin definir"} />
          <Row label="Inbound" value={conn.inboundMode} />
        </div>
        <p className="mt-3 text-xs text-slate-500">
          No existe API de entregas: solo podemos hacer un ping a tu endpoint. Meta firma con el secreto de
          EasyCoexistence, así que no es verificable de tu lado.
        </p>
        <button onClick={test} disabled={busy || !conn.webhookUrl} className="btn-ghost mt-3 w-full">
          Probar webhook
        </button>
      </div>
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
      {msg && <p className="mt-2 text-sm text-slate-500">{msg}</p>}
      <div className="mt-3 space-y-3">
        {rows.map((e) => (
          <div key={e.id} className="flex gap-3">
            <div className="mt-1 h-2 w-2 shrink-0 rounded-full bg-emerald-500" />
            <div>
              <div className="text-sm font-medium">{e.type}</div>
              <div className="text-xs text-slate-500">{e.summary}</div>
              <div className="text-xs text-slate-400">{formatDate(e.occurredAt)}</div>
            </div>
          </div>
        ))}
        {rows.length === 0 && !msg && <p className="text-sm text-slate-500">Sin eventos.</p>}
      </div>
    </div>
  );
}
