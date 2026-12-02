"use client";

import { useCallback, useEffect, useState } from "react";
import { AdminTabs } from "../tabs";

type Provider = {
  id: string;
  name: string;
  kind: string;
  country: string;
  currency: string;
  enabled: boolean;
  testMode: boolean;
  sortOrder: number;
  publicConfig: Record<string, string>;
  hasSecret: boolean;
};

type Field = { key: string; label: string };
type Preset = { label: string; country: string; currency: string; public: Field[]; secret: Field[] };

const PRESETS: Record<string, Preset> = {
  wompi: {
    label: "Wompi",
    country: "CO",
    currency: "COP",
    public: [
      { key: "publicKey", label: "Llave pública" },
      { key: "merchantId", label: "Merchant ID" },
    ],
    secret: [
      { key: "privateKey", label: "Llave privada" },
      { key: "eventsSecret", label: "Secreto de eventos" },
    ],
  },
  bold: {
    label: "Bold",
    country: "CO",
    currency: "COP",
    public: [
      { key: "identityKey", label: "Identity key" },
      { key: "merchantId", label: "Merchant ID" },
    ],
    secret: [{ key: "secretKey", label: "Secret key" }],
  },
  breb: {
    label: "Bre-B (llave / QR)",
    country: "CO",
    currency: "COP",
    public: [
      { key: "llave", label: "Llave Bre-B" },
      { key: "alias", label: "Alias" },
    ],
    secret: [{ key: "apiKey", label: "API key / token" }],
  },
  dlocal: {
    label: "dLocal Go",
    country: "CO",
    currency: "USD",
    public: [{ key: "merchantId", label: "Merchant ID" }],
    secret: [
      { key: "apiKey", label: "API key" },
      { key: "secretKey", label: "Secret key" },
    ],
  },
  other: {
    label: "Otro",
    country: "CO",
    currency: "COP",
    public: [{ key: "publicKey", label: "Dato público" }],
    secret: [{ key: "secretKey", label: "Secreto" }],
  },
};

type Form = {
  name: string;
  kind: string;
  country: string;
  currency: string;
  enabled: boolean;
  testMode: boolean;
  sortOrder: number;
  publicConfig: Record<string, string>;
  secretConfig: Record<string, string>;
};

function emptyForm(): Form {
  return {
    name: "",
    kind: "wompi",
    country: "CO",
    currency: "COP",
    enabled: false,
    testMode: true,
    sortOrder: 0,
    publicConfig: {},
    secretConfig: {},
  };
}

export default function AdminPagos() {
  const [rows, setRows] = useState<Provider[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [form, setForm] = useState<Form | null>(null);
  const [editing, setEditing] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    const r = await fetch("/api/admin/payment-providers");
    const j = await r.json().catch(() => ({}));
    if (!r.ok) setError(j.error || `Error ${r.status}`);
    else setRows(j.data || []);
    setLoading(false);
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  function startCreate() {
    setEditing(null);
    setForm(emptyForm());
  }

  function startEdit(p: Provider) {
    setEditing(p.id);
    setForm({
      name: p.name,
      kind: p.kind,
      country: p.country,
      currency: p.currency,
      enabled: p.enabled,
      testMode: p.testMode,
      sortOrder: p.sortOrder,
      publicConfig: { ...p.publicConfig },
      secretConfig: {},
    });
  }

  function changeKind(kind: string) {
    const preset = PRESETS[kind];
    setForm((f) =>
      f
        ? {
            ...f,
            kind,
            country: f.country || preset.country,
            currency: f.currency || preset.currency,
          }
        : f
    );
  }

  async function save(e: React.FormEvent) {
    e.preventDefault();
    if (!form) return;
    setSaving(true);
    setError("");
    const payload = form;
    const r = await fetch(
      editing ? `/api/admin/payment-providers/${editing}` : "/api/admin/payment-providers",
      {
        method: editing ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      }
    );
    const j = await r.json().catch(() => ({}));
    setSaving(false);
    if (!r.ok) {
      setError(j.error || `Error ${r.status}`);
      return;
    }
    setForm(null);
    setEditing(null);
    load();
  }

  async function toggle(p: Provider) {
    const r = await fetch(`/api/admin/payment-providers/${p.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ enabled: !p.enabled }),
    });
    if (r.ok) load();
  }

  async function remove(p: Provider) {
    if (!window.confirm(`¿Eliminar la pasarela "${p.name}"? No se borran pagos históricos.`)) return;
    const r = await fetch(`/api/admin/payment-providers/${p.id}`, { method: "DELETE" });
    if (r.ok) load();
  }

  const preset = form ? PRESETS[form.kind] || PRESETS.other : null;

  return (
    <div className="mx-auto max-w-5xl">
      <AdminTabs active="pagos" />
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold">Pasarelas de pago</h1>
          <p className="text-sm text-slate-500">
            Activa, desactiva o agrega pasarelas. Los secretos se guardan cifrados y no se muestran.
          </p>
        </div>
        <button onClick={startCreate} className="btn-primary">Nueva pasarela</button>
      </div>

      {error && <p className="mt-3 text-sm text-red-600">{error}</p>}

      {form && preset && (
        <form onSubmit={save} className="card mt-5 p-5">
          <h2 className="font-semibold">{editing ? "Editar pasarela" : "Nueva pasarela"}</h2>
          <div className="mt-4 grid gap-3 sm:grid-cols-2">
            <label className="text-sm">
              <span className="text-slate-600">Nombre</span>
              <input
                required
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                placeholder="Wompi Colombia"
                className="input mt-1"
              />
            </label>
            <label className="text-sm">
              <span className="text-slate-600">Tipo</span>
              <select
                value={form.kind}
                onChange={(e) => changeKind(e.target.value)}
                className="input mt-1"
              >
                {Object.entries(PRESETS).map(([k, p]) => (
                  <option key={k} value={k}>{p.label}</option>
                ))}
              </select>
            </label>
            <label className="text-sm">
              <span className="text-slate-600">País</span>
              <input
                value={form.country}
                onChange={(e) => setForm({ ...form, country: e.target.value.toUpperCase().slice(0, 2) })}
                className="input mt-1"
              />
            </label>
            <label className="text-sm">
              <span className="text-slate-600">Moneda</span>
              <input
                value={form.currency}
                onChange={(e) => setForm({ ...form, currency: e.target.value.toUpperCase().slice(0, 3) })}
                className="input mt-1"
              />
            </label>
            <label className="text-sm">
              <span className="text-slate-600">Orden</span>
              <input
                type="number"
                min={0}
                max={999}
                value={form.sortOrder}
                onChange={(e) => setForm({ ...form, sortOrder: Number(e.target.value) })}
                className="input mt-1"
              />
            </label>
            <div className="flex items-end gap-4 text-sm">
              <label className="flex items-center gap-2">
                <input
                  type="checkbox"
                  checked={form.enabled}
                  onChange={(e) => setForm({ ...form, enabled: e.target.checked })}
                />
                Activa
              </label>
              <label className="flex items-center gap-2">
                <input
                  type="checkbox"
                  checked={form.testMode}
                  onChange={(e) => setForm({ ...form, testMode: e.target.checked })}
                />
                Modo prueba
              </label>
            </div>
          </div>

          <div className="mt-5 grid gap-4 sm:grid-cols-2">
            <div>
              <h3 className="text-xs font-bold uppercase tracking-wide text-slate-500">Datos públicos</h3>
              <div className="mt-2 space-y-2">
                {preset.public.map((f) => (
                  <label key={f.key} className="block text-sm">
                    <span className="text-slate-600">{f.label}</span>
                    <input
                      value={form.publicConfig[f.key] || ""}
                      onChange={(e) =>
                        setForm({ ...form, publicConfig: { ...form.publicConfig, [f.key]: e.target.value } })
                      }
                      className="input mt-1"
                    />
                  </label>
                ))}
              </div>
            </div>
            <div>
              <h3 className="text-xs font-bold uppercase tracking-wide text-slate-500">Secretos</h3>
              <p className="text-xs text-slate-500">
                {editing ? "Déjalos vacíos para conservar los actuales." : "Se guardan cifrados."}
              </p>
              <div className="mt-2 space-y-2">
                {preset.secret.map((f) => (
                  <label key={f.key} className="block text-sm">
                    <span className="text-slate-600">{f.label}</span>
                    <input
                      type="password"
                      value={form.secretConfig[f.key] || ""}
                      onChange={(e) =>
                        setForm({ ...form, secretConfig: { ...form.secretConfig, [f.key]: e.target.value } })
                      }
                      placeholder={editing ? "•••••• (sin cambios)" : ""}
                      className="input mt-1"
                    />
                  </label>
                ))}
              </div>
            </div>
          </div>

          <div className="mt-5 flex gap-2">
            <button type="submit" disabled={saving} className="btn-primary">
              {saving ? "Guardando…" : "Guardar"}
            </button>
            <button type="button" onClick={() => setForm(null)} className="btn-ghost">Cancelar</button>
          </div>
        </form>
      )}

      {loading ? (
        <p className="mt-5 text-sm text-slate-500">Cargando…</p>
      ) : rows.length === 0 ? (
        <div className="card mt-5 p-6 text-sm text-slate-600">
          No hay pasarelas configuradas. Crea Wompi, Bold, Bre-B o dLocal Go cuando tengas las llaves.
        </div>
      ) : (
        <div className="mt-5 space-y-3">
          {rows.map((p) => (
            <div key={p.id} className="card flex flex-wrap items-center gap-4 p-4">
              <button
                onClick={() => toggle(p)}
                aria-label={p.enabled ? "Desactivar" : "Activar"}
                className={`relative h-6 w-11 shrink-0 rounded-full transition ${
                  p.enabled ? "bg-emerald-600" : "bg-slate-300"
                }`}
              >
                <span
                  className={`absolute top-0.5 h-5 w-5 rounded-full bg-white transition-all ${
                    p.enabled ? "left-[22px]" : "left-0.5"
                  }`}
                />
              </button>
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-semibold">{p.name}</span>
                  <span className="badge border-slate-200 bg-slate-50 text-slate-600">
                    {(PRESETS[p.kind]?.label) || p.kind}
                  </span>
                  <span className="badge border-slate-200 bg-slate-50 text-slate-600">
                    {p.country} · {p.currency}
                  </span>
                  <span
                    className={`badge ${
                      p.testMode
                        ? "border-amber-200 bg-amber-50 text-amber-700"
                        : "border-emerald-200 bg-emerald-50 text-emerald-700"
                    }`}
                  >
                    {p.testMode ? "Prueba" : "Producción"}
                  </span>
                  {p.hasSecret ? (
                    <span className="badge border-emerald-200 bg-emerald-50 text-emerald-700">Llaves guardadas</span>
                  ) : (
                    <span className="badge border-amber-200 bg-amber-50 text-amber-700">Sin llaves</span>
                  )}
                </div>
              </div>
              <div className="flex gap-2">
                <button onClick={() => startEdit(p)} className="btn-ghost">Editar</button>
                <button onClick={() => remove(p)} className="text-sm font-semibold text-red-600 hover:underline">
                  Eliminar
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
