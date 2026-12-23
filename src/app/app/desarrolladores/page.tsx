"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  Check,
  Code2,
  Copy,
  KeyRound,
  Link2,
  Plus,
  Trash2,
  Users,
} from "lucide-react";
import { API_SCOPES, DEFAULT_API_SCOPES } from "@/lib/developer-scopes";

type Tenant = {
  id: string;
  name: string;
  externalRef: string;
  connectionCount: number;
  createdAt: string;
};

type KeyRow = {
  id: string;
  name: string;
  prefix: string;
  scopes: string[];
  lastUsedAt: string | null;
  revokedAt: string | null;
  createdAt: string;
};

type LinkRow = {
  id: string;
  tenantId: string;
  tenantName: string;
  tenantRef: string;
  provider?: string;
  label: string | null;
  webhookUrl: string | null;
  expiresAt: string;
  usedAt: string | null;
  connectionId: string | null;
  createdAt: string;
  url: string;
};

type Tab = "links" | "tenants" | "keys" | "docs";

const DATE = new Intl.DateTimeFormat("es", { dateStyle: "medium" });

function date(value: string | null) {
  return value ? DATE.format(new Date(value)) : "—";
}

function CopyButton({ value, label = "Copiar" }: { value: string; label?: string }) {
  const [done, setDone] = useState(false);
  async function copy() {
    await navigator.clipboard.writeText(value);
    setDone(true);
    setTimeout(() => setDone(false), 1500);
  }
  return (
    <button type="button" onClick={copy} className="btn-ghost h-8 px-2 text-xs">
      {done ? <Check className="size-3.5 text-accent" /> : <Copy className="size-3.5" />}
      {done ? "Copiado" : label}
    </button>
  );
}

export default function Desarrolladores() {
  const [tab, setTab] = useState<Tab>("links");
  const [tenants, setTenants] = useState<Tenant[]>([]);
  const [keys, setKeys] = useState<KeyRow[]>([]);
  const [links, setLinks] = useState<LinkRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const [tenantName, setTenantName] = useState("");
  const [tenantRef, setTenantRef] = useState("");
  const [linkTenant, setLinkTenant] = useState("");
  const [linkLabel, setLinkLabel] = useState("");
  const [linkProvider, setLinkProvider] = useState<"easy" | "openbsp">("easy");
  const [linkWebhook, setLinkWebhook] = useState("");
  const [linkVerify, setLinkVerify] = useState("");
  const [linkDays, setLinkDays] = useState("7");
  const [keyName, setKeyName] = useState("");
  const [keyScopes, setKeyScopes] = useState<string[]>([...DEFAULT_API_SCOPES]);
  const [newKey, setNewKey] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const origin = useMemo(
    () => (typeof window === "undefined" ? "" : window.location.origin),
    []
  );

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const [t, k, l] = await Promise.all([
        fetch("/api/developer/tenants", { cache: "no-store" }).then((r) => r.json()),
        fetch("/api/developer/keys", { cache: "no-store" }).then((r) => r.json()),
        fetch("/api/developer/links", { cache: "no-store" }).then((r) => r.json()),
      ]);
      setTenants(t.data || []);
      setKeys(k.data || []);
      setLinks(l.data || []);
      setLinkTenant((current) => current || t.data?.[0]?.id || "");
    } catch {
      setError("No se pudieron cargar los datos de desarrollador.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  async function createTenant(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const res = await fetch("/api/developer/tenants", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: tenantName, externalRef: tenantRef }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error);
      setTenantName("");
      setTenantRef("");
      setNotice("Cliente creado.");
      await load();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function createLink(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const res = await fetch("/api/developer/links", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          tenantId: linkTenant,
          provider: linkProvider,
          label: linkLabel,
          webhookUrl: linkWebhook,
          webhookVerifyToken: linkVerify,
          days: Number(linkDays),
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error);
      setLinkLabel("");
      setNotice("Enlace creado. Cópialo y compártelo con tu cliente.");
      await navigator.clipboard.writeText(data.data.url).catch(() => {});
      await load();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function createKey(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError("");
    setNotice("");
    setNewKey(null);
    try {
      const res = await fetch("/api/developer/keys", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: keyName, scopes: keyScopes }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error);
      setNewKey(data.key);
      setKeyName("");
      await load();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function revokeKey(id: string) {
    if (!confirm("¿Revocar esta clave? Las integraciones que la usen dejarán de funcionar.")) return;
    const res = await fetch(`/api/developer/keys/${id}`, { method: "DELETE" });
    if (res.ok) await load();
  }

  async function deleteLink(id: string) {
    if (!confirm("¿Eliminar este enlace?")) return;
    const res = await fetch(`/api/developer/links/${id}`, { method: "DELETE" });
    if (res.ok) await load();
  }

  function toggleScope(scope: string) {
    setKeyScopes((prev) =>
      prev.includes(scope) ? prev.filter((s) => s !== scope) : [...prev, scope]
    );
  }

  const tabs: { key: Tab; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
    { key: "links", label: "Enlaces", icon: Link2 },
    { key: "tenants", label: "Clientes", icon: Users },
    { key: "keys", label: "API keys", icon: KeyRound },
    { key: "docs", label: "Docs", icon: Code2 },
  ];

  return (
    <div className="mx-auto max-w-6xl">
      <div>
        <h1 className="font-display text-2xl font-semibold tracking-tight">Desarrolladores</h1>
        <p className="mt-1 max-w-2xl text-sm text-muted">
          Crea clientes, genera enlaces de onboarding y conecta tus sistemas con la API v1 de Coexis.
          Tu API key de EasyCoexistence nunca se comparte.
        </p>
      </div>

      {error && <p className="mt-4 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>}
      {notice && <p className="mt-4 rounded-lg bg-accent-soft px-3 py-2 text-sm text-accent">{notice}</p>}

      <div className="mt-5 flex flex-wrap gap-1 rounded-xl border border-border bg-surface-2 p-1">
        {tabs.map(({ key, label, icon: Icon }) => (
          <button
            key={key}
            type="button"
            onClick={() => setTab(key)}
            className={`flex items-center gap-2 rounded-lg px-3 py-2 text-sm font-medium transition-colors ${
              tab === key ? "bg-surface text-foreground shadow-sm" : "text-muted hover:text-foreground"
            }`}
          >
            <Icon className="size-4" />
            {label}
          </button>
        ))}
      </div>

      {loading ? (
        <div className="mt-4 grid gap-4 lg:grid-cols-[1fr_380px]">
          <div className="card h-72 animate-pulse bg-surface-2/50" />
          <div className="card h-72 animate-pulse bg-surface-2/50" />
        </div>
      ) : (
        <>
          {tab === "links" && (
            <div className="mt-4 grid gap-4 lg:grid-cols-[1fr_380px]">
              <div className="card overflow-hidden">
                <div className="border-b border-border px-5 py-3">
                  <h2 className="text-sm font-semibold">Enlaces de onboarding</h2>
                  <p className="text-xs text-muted">Cada enlace conecta un número y es de un solo uso.</p>
                </div>
                {links.length === 0 ? (
                  <p className="px-5 py-10 text-center text-sm text-muted">
                    Aún no hay enlaces. Crea un cliente y genera el primero.
                  </p>
                ) : (
                  <ul className="divide-y divide-border">
                    {links.map((l) => {
                      const expired = !l.usedAt && new Date(l.expiresAt) < new Date();
                      return (
                        <li key={l.id} className="px-5 py-4">
                          <div className="flex items-start justify-between gap-3">
                            <div className="min-w-0">
                              <div className="flex flex-wrap items-center gap-2">
                                <p className="text-sm font-medium">{l.tenantName}</p>
                                <span
                                  className={`badge ${
                                    l.provider === "openbsp"
                                      ? "border-violet-200 bg-violet-50 text-violet-700"
                                      : "border-sky-200 bg-sky-50 text-sky-700"
                                  }`}
                                >
                                  {l.provider === "openbsp" ? "OpenBSP" : "Easy"}
                                </span>
                                <span
                                  className={`badge ${
                                    l.usedAt
                                      ? "border-border bg-surface-2 text-muted"
                                      : expired
                                        ? "border-red-200 bg-red-50 text-red-700"
                                        : "border-emerald-200 bg-emerald-50 text-emerald-700"
                                  }`}
                                >
                                  {l.usedAt ? "Usado" : expired ? "Expirado" : "Activo"}
                                </span>
                              </div>
                              <p className="mt-0.5 text-xs text-muted">
                                {l.label || "Sin etiqueta"} · vence {date(l.expiresAt)}
                              </p>
                              <p className="mt-1 truncate font-mono text-[11px] text-muted">{l.url}</p>
                            </div>
                            <div className="flex shrink-0 items-center gap-1">
                              <CopyButton value={l.url} label="Copiar" />
                              <button
                                type="button"
                                onClick={() => deleteLink(l.id)}
                                className="grid size-8 place-items-center rounded-lg text-muted hover:bg-red-50 hover:text-red-600"
                                aria-label="Eliminar enlace"
                              >
                                <Trash2 className="size-4" />
                              </button>
                            </div>
                          </div>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </div>

              <form onSubmit={createLink} className="card h-fit space-y-3 p-5">
                <div className="flex items-center gap-2">
                  <Plus className="size-4 text-accent" />
                  <h2 className="text-sm font-semibold">Nuevo enlace</h2>
                </div>
                <div>
                  <label className="label" htmlFor="link-tenant">Cliente</label>
                  <select
                    id="link-tenant"
                    className="input"
                    value={linkTenant}
                    onChange={(e) => setLinkTenant(e.target.value)}
                    required
                  >
                    <option value="">Selecciona un cliente</option>
                    {tenants.map((t) => (
                      <option key={t.id} value={t.id}>{t.name}</option>
                    ))}
                  </select>
                  {tenants.length === 0 && (
                    <p className="mt-1 text-xs text-muted">Primero crea un cliente en la pestaña Clientes.</p>
                  )}
                </div>
                <div>
                  <label className="label" htmlFor="link-provider">Proveedor</label>
                  <select
                    id="link-provider"
                    className="input"
                    value={linkProvider}
                    onChange={(e) => setLinkProvider(e.target.value as "easy" | "openbsp")}
                  >
                    <option value="easy">EasyCoexistence (Coexistence)</option>
                    <option value="openbsp">OpenBSP (WhatsApp dedicado y coexistencia)</option>
                  </select>
                </div>
                <div>
                  <label className="label" htmlFor="link-label">Etiqueta interna</label>
                  <input
                    id="link-label"
                    className="input"
                    placeholder="Ej. Sucursal centro"
                    value={linkLabel}
                    onChange={(e) => setLinkLabel(e.target.value)}
                  />
                </div>
                <div>
                  <label className="label" htmlFor="link-webhook">Webhook del cliente (opcional)</label>
                  <input
                    id="link-webhook"
                    className="input"
                    placeholder="https://cliente.com/api/whatsapp/webhook"
                    value={linkWebhook}
                    onChange={(e) => setLinkWebhook(e.target.value)}
                  />
                  <p className="mt-1 text-xs text-muted">
                    Si lo dejas vacío, el cliente deberá indicar su URL obligatoriamente al conectar.
                  </p>
                </div>
                <div>
                  <label className="label" htmlFor="link-verify">Verify token (opcional)</label>
                  <input
                    id="link-verify"
                    className="input"
                    placeholder="Mínimo 8 caracteres"
                    value={linkVerify}
                    onChange={(e) => setLinkVerify(e.target.value)}
                  />
                  <p className="mt-1 text-xs text-muted">
                    Debe coincidir con el endpoint del cliente. Coexis no recibe los mensajes.
                  </p>
                </div>
                <div>
                  <label className="label" htmlFor="link-days">Vigencia (días)</label>
                  <input
                    id="link-days"
                    type="number"
                    min={1}
                    max={30}
                    className="input"
                    value={linkDays}
                    onChange={(e) => setLinkDays(e.target.value)}
                  />
                </div>
                <button type="submit" className="btn-primary w-full" disabled={busy || !linkTenant}>
                  {busy ? "Creando…" : "Crear enlace"}
                </button>
              </form>
            </div>
          )}

          {tab === "tenants" && (
            <div className="mt-4 grid gap-4 lg:grid-cols-[1fr_380px]">
              <div className="card overflow-hidden">
                <div className="border-b border-border px-5 py-3">
                  <h2 className="text-sm font-semibold">Clientes</h2>
                  <p className="text-xs text-muted">Separa conexiones y enlaces por cliente o sucursal.</p>
                </div>
                {tenants.length === 0 ? (
                  <p className="px-5 py-10 text-center text-sm text-muted">Aún no hay clientes.</p>
                ) : (
                  <ul className="divide-y divide-border">
                    {tenants.map((t) => (
                      <li key={t.id} className="flex items-center justify-between gap-3 px-5 py-4">
                        <div className="min-w-0">
                          <p className="truncate text-sm font-medium">{t.name}</p>
                          <p className="truncate font-mono text-[11px] text-muted">{t.externalRef}</p>
                        </div>
                        <div className="shrink-0 text-right">
                          <p className="text-sm font-medium">{t.connectionCount}</p>
                          <p className="text-[11px] text-muted">
                            {t.connectionCount === 1 ? "conexión" : "conexiones"}
                          </p>
                        </div>
                      </li>
                    ))}
                  </ul>
                )}
              </div>

              <form onSubmit={createTenant} className="card h-fit space-y-3 p-5">
                <div className="flex items-center gap-2">
                  <Plus className="size-4 text-accent" />
                  <h2 className="text-sm font-semibold">Nuevo cliente</h2>
                </div>
                <div>
                  <label className="label" htmlFor="tenant-name">Nombre</label>
                  <input
                    id="tenant-name"
                    className="input"
                    placeholder="Ej. Clínica Norte"
                    value={tenantName}
                    onChange={(e) => setTenantName(e.target.value)}
                    required
                  />
                </div>
                <div>
                  <label className="label" htmlFor="tenant-ref">Identificador</label>
                  <input
                    id="tenant-ref"
                    className="input"
                    placeholder="clinica-norte"
                    value={tenantRef}
                    onChange={(e) => setTenantRef(e.target.value)}
                  />
                  <p className="mt-1 text-xs text-muted">Si lo dejas vacío se genera del nombre.</p>
                </div>
                <button type="submit" className="btn-primary w-full" disabled={busy}>
                  {busy ? "Creando…" : "Crear cliente"}
                </button>
              </form>
            </div>
          )}

          {tab === "keys" && (
            <div className="mt-4 grid gap-4 lg:grid-cols-[1fr_380px]">
              <div className="card overflow-hidden">
                <div className="border-b border-border px-5 py-3">
                  <h2 className="text-sm font-semibold">API keys</h2>
                  <p className="text-xs text-muted">La clave completa solo se muestra al crearla.</p>
                </div>
                {keys.length === 0 ? (
                  <p className="px-5 py-10 text-center text-sm text-muted">Aún no hay claves.</p>
                ) : (
                  <ul className="divide-y divide-border">
                    {keys.map((k) => (
                      <li key={k.id} className="px-5 py-4">
                        <div className="flex items-start justify-between gap-3">
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-2">
                              <p className="text-sm font-medium">{k.name}</p>
                              {k.revokedAt && (
                                <span className="badge border-border bg-surface-2 text-muted">Revocada</span>
                              )}
                            </div>
                            <p className="mt-0.5 font-mono text-xs text-muted">{k.prefix}…</p>
                            <p className="mt-1 text-[11px] text-muted">
                              {k.scopes.length} scopes · último uso {date(k.lastUsedAt)}
                            </p>
                          </div>
                          {!k.revokedAt && (
                            <button
                              type="button"
                              onClick={() => revokeKey(k.id)}
                              className="btn-ghost h-8 px-2 text-xs text-red-600"
                            >
                              <Trash2 className="size-3.5" />
                              Revocar
                            </button>
                          )}
                        </div>
                      </li>
                    ))}
                  </ul>
                )}
              </div>

              <form onSubmit={createKey} className="card h-fit space-y-3 p-5">
                <div className="flex items-center gap-2">
                  <KeyRound className="size-4 text-accent" />
                  <h2 className="text-sm font-semibold">Nueva API key</h2>
                </div>
                <div>
                  <label className="label" htmlFor="key-name">Nombre</label>
                  <input
                    id="key-name"
                    className="input"
                    placeholder="Ej. Producción n8n"
                    value={keyName}
                    onChange={(e) => setKeyName(e.target.value)}
                    required
                  />
                </div>
                <div>
                  <p className="label">Scopes</p>
                  <div className="space-y-2">
                    {API_SCOPES.map((scope) => (
                      <label key={scope.key} className="flex items-center gap-2 text-sm">
                        <input
                          type="checkbox"
                          className="size-4 rounded border-border"
                          checked={keyScopes.includes(scope.key)}
                          onChange={() => toggleScope(scope.key)}
                        />
                        <span>{scope.label}</span>
                        <code className="ml-auto text-[11px] text-muted">{scope.key}</code>
                      </label>
                    ))}
                  </div>
                </div>
                <button type="submit" className="btn-primary w-full" disabled={busy || !keyName.trim()}>
                  {busy ? "Creando…" : "Crear clave"}
                </button>
                {newKey && (
                  <div className="rounded-lg border border-amber-300 bg-amber-50 p-3">
                    <p className="text-xs font-medium text-amber-800">
                      Copia esta clave ahora. No se volverá a mostrar.
                    </p>
                    <code className="mt-2 block break-all rounded bg-white/70 p-2 text-[11px] text-amber-900">
                      {newKey}
                    </code>
                    <CopyButton value={newKey} label="Copiar clave" />
                  </div>
                )}
              </form>
            </div>
          )}

          {tab === "docs" && (
            <div className="mt-4 grid gap-4 lg:grid-cols-[1fr_380px]">
              <div className="space-y-4">
                <section className="card p-5">
                  <h2 className="text-sm font-semibold">Base URL</h2>
                  <div className="mt-2 flex items-center justify-between gap-2 rounded-lg bg-surface-2 p-3">
                    <code className="text-xs">{origin}/api/v1</code>
                    <CopyButton value={`${origin}/api/v1`} />
                  </div>
                  <p className="mt-2 text-xs text-muted">
                    Autentica con <code>Authorization: Bearer cx_live_…</code>. Nunca uses una key en el navegador.
                  </p>
                </section>

                <section className="card p-5">
                  <h2 className="text-sm font-semibold">1. Crear cliente</h2>
                  <pre className="mt-2 overflow-x-auto rounded-lg bg-surface-2 p-3 text-[11px] leading-relaxed">
{`curl -X POST ${origin}/api/v1/tenants \\
  -H "Authorization: Bearer $COEXIS_KEY" \\
  -H "Content-Type: application/json" \\
  -d '{"name":"Clínica Norte","external_ref":"clinica-norte"}'`}
                  </pre>
                </section>

                <section className="card p-5">
                  <h2 className="text-sm font-semibold">2. Generar enlace de onboarding</h2>
                  <pre className="mt-2 overflow-x-auto rounded-lg bg-surface-2 p-3 text-[11px] leading-relaxed">
{`curl -X POST ${origin}/api/v1/tenants/TENANT_ID/onboarding-link \\
  -H "Authorization: Bearer $COEXIS_KEY" \\
  -H "Content-Type: application/json" \\
  -d '{"label":"Sucursal centro","expires_in_days":7}'`}
                  </pre>
                  <p className="mt-2 text-xs text-muted">
                    Envía la URL devuelta a tu cliente. Al terminar, la conexión queda ligada a tu tenant y
                    el cliente ve su propio panel.
                  </p>
                </section>

                <section className="card p-5">
                  <h2 className="text-sm font-semibold">3. Leer conexiones y eventos</h2>
                  <pre className="mt-2 overflow-x-auto rounded-lg bg-surface-2 p-3 text-[11px] leading-relaxed">
{`curl "${origin}/api/v1/connections?tenant_id=TENANT_ID" \\
  -H "Authorization: Bearer $COEXIS_KEY"

curl "${origin}/api/v1/events?tenant_id=TENANT_ID&limit=50" \\
  -H "Authorization: Bearer $COEXIS_KEY"`}
                  </pre>
                </section>
              </div>

              <aside className="card h-fit p-5">
                <h2 className="text-sm font-semibold">Endpoints</h2>
                <ul className="mt-3 space-y-2 text-xs">
                  {[
                    ["GET", "/health"],
                    ["GET", "/connections"],
                    ["GET", "/connections/:id"],
                    ["GET", "/tenants"],
                    ["POST", "/tenants"],
                    ["GET", "/tenants/:id"],
                    ["GET", "/tenants/:id/connections"],
                    ["GET", "/tenants/:id/onboarding-link"],
                    ["POST", "/tenants/:id/onboarding-link"],
                    ["GET", "/events"],
                  ].map(([method, path]) => (
                    <li key={method + path} className="flex items-center gap-2">
                      <span className="w-10 shrink-0 text-[10px] font-semibold text-accent">{method}</span>
                      <code className="truncate text-muted">{path}</code>
                    </li>
                  ))}
                </ul>
                <p className="mt-4 rounded-lg bg-surface-2 p-3 text-[11px] text-muted">
                  Prueba con <code>GET /api/v1/health</code> y el header Bearer. Sin clave, la API responde 401.
                </p>
              </aside>
            </div>
          )}
        </>
      )}
    </div>
  );
}
