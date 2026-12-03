"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  Bell,
  Building2,
  Check,
  Copy,
  ExternalLink,
  Palette,
  Plus,
  RefreshCw,
  Send,
  Trash2,
  Webhook,
} from "lucide-react";

type Settings = {
  alertLocale: string;
  lifecycleUrl: string | null;
  hasLifecycleSecret: boolean;
  brandName: string | null;
  brandLogoUrl: string | null;
  brandColor: string;
  supportEmail: string | null;
  website: string | null;
  intro: string | null;
  defaultLocale: string;
};

type Destination = {
  id: string;
  type: string;
  label: string | null;
  active: boolean;
  host: string;
  createdAt: string;
};

type Delivery = {
  id: string;
  event: string;
  status: string;
  responseStatus: number | null;
  error: string | null;
  createdAt: string;
  deliveredAt: string | null;
};

type Payload = {
  account: { id: string; name: string | null; email: string | null };
  settings: Settings;
  destinations: Destination[];
  deliveries: Delivery[];
};

type Tab = "alerts" | "webhooks" | "brand" | "org";

const DATE = new Intl.DateTimeFormat("es", { dateStyle: "medium", timeStyle: "short" });

function fmt(value: string | null) {
  return value ? DATE.format(new Date(value)) : "—";
}

function CopyButton({ value }: { value: string }) {
  const [done, setDone] = useState(false);
  return (
    <button
      type="button"
      className="btn-ghost h-8 px-2 text-xs"
      onClick={async () => {
        await navigator.clipboard.writeText(value);
        setDone(true);
        setTimeout(() => setDone(false), 1500);
      }}
    >
      {done ? <Check className="size-3.5 text-accent" /> : <Copy className="size-3.5" />}
      {done ? "Copiado" : "Copiar"}
    </button>
  );
}

export default function Configuracion() {
  const [tab, setTab] = useState<Tab>("alerts");
  const [data, setData] = useState<Payload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);

  const [alertLocale, setAlertLocale] = useState("es");
  const [alertType, setAlertType] = useState("slack");
  const [alertLabel, setAlertLabel] = useState("");
  const [alertUrl, setAlertUrl] = useState("");

  const [lifecycleUrl, setLifecycleUrl] = useState("");
  const [secret, setSecret] = useState<string | null>(null);

  const [brandName, setBrandName] = useState("");
  const [brandLogoUrl, setBrandLogoUrl] = useState("");
  const [brandColor, setBrandColor] = useState("#097a50");
  const [supportEmail, setSupportEmail] = useState("");
  const [website, setWebsite] = useState("");
  const [intro, setIntro] = useState("");
  const [defaultLocale, setDefaultLocale] = useState("es");

  const applySettings = useCallback((settings: Settings) => {
    setAlertLocale(settings.alertLocale);
    setLifecycleUrl(settings.lifecycleUrl || "");
    setBrandName(settings.brandName || "");
    setBrandLogoUrl(settings.brandLogoUrl || "");
    setBrandColor(settings.brandColor || "#097a50");
    setSupportEmail(settings.supportEmail || "");
    setWebsite(settings.website || "");
    setIntro(settings.intro || "");
    setDefaultLocale(settings.defaultLocale);
  }, []);

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const res = await fetch("/api/settings", { cache: "no-store" });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "No se pudo cargar la configuración");
      setData(json);
      applySettings(json.settings);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setLoading(false);
    }
  }, [applySettings]);

  useEffect(() => {
    load();
  }, [load]);

  async function saveSettings(patch: Record<string, unknown>) {
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const res = await fetch("/api/settings", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(patch),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "No se pudo guardar");
      setData((prev) => (prev ? { ...prev, settings: json.settings } : prev));
      applySettings(json.settings);
      setNotice("Cambios guardados.");
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function addDestination(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const res = await fetch("/api/settings/alerts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ type: alertType, label: alertLabel, url: alertUrl }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "No se pudo añadir el destino");
      setAlertUrl("");
      setAlertLabel("");
      setNotice("Destino añadido.");
      await load();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function testDestination(id: string) {
    setError("");
    setNotice("");
    const res = await fetch(`/api/settings/alerts/${id}/test`, { method: "POST" });
    const json = await res.json();
    if (!res.ok) setError(json.error || "No se pudo enviar la prueba");
    else setNotice("Prueba enviada. Revisa el destino.");
  }

  async function toggleDestination(id: string, active: boolean) {
    const res = await fetch(`/api/settings/alerts/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ active }),
    });
    if (res.ok) await load();
  }

  async function deleteDestination(id: string) {
    if (!confirm("¿Eliminar este destino de alertas?")) return;
    const res = await fetch(`/api/settings/alerts/${id}`, { method: "DELETE" });
    if (res.ok) await load();
  }

  async function saveLifecycle(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError("");
    setNotice("");
    setSecret(null);
    try {
      const res = await fetch("/api/settings/lifecycle", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ url: lifecycleUrl.trim() || null }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "No se pudo guardar el webhook");
      setData((prev) => (prev ? { ...prev, settings: json.settings } : prev));
      applySettings(json.settings);
      if (json.secret) setSecret(json.secret);
      setNotice("Webhook guardado.");
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function testLifecycle() {
    setError("");
    setNotice("");
    const res = await fetch("/api/settings/lifecycle/test", { method: "POST" });
    const json = await res.json();
    if (!res.ok) setError(json.error || "No se pudo enviar la prueba");
    else setNotice("Evento de prueba enviado.");
  }

  async function rotateSecret() {
    if (!confirm("¿Rotar el secreto? Debes actualizarlo en tu integración.")) return;
    setError("");
    setSecret(null);
    const res = await fetch("/api/settings/lifecycle/rotate", { method: "POST" });
    const json = await res.json();
    if (!res.ok) setError(json.error || "No se pudo rotar el secreto");
    else {
      setSecret(json.secret);
      setNotice("Secreto rotado. Cópialo ahora.");
    }
  }

  async function saveBranding(e: React.FormEvent) {
    e.preventDefault();
    await saveSettings({
      brandName,
      brandLogoUrl,
      brandColor,
      supportEmail,
      website,
      intro,
      defaultLocale,
    });
  }

  const tabs = useMemo(
    () =>
      [
        { key: "alerts" as const, label: "Alertas", icon: Bell },
        { key: "webhooks" as const, label: "Webhooks", icon: Webhook },
        { key: "brand" as const, label: "Marca", icon: Palette },
        { key: "org" as const, label: "Organización", icon: Building2 },
      ],
    []
  );

  if (loading && !data) {
    return <div className="card h-64 animate-pulse bg-surface-2/50" />;
  }

  return (
    <div className="mx-auto max-w-5xl">
      <div>
        <h1 className="font-display text-2xl font-semibold tracking-tight">Configuración</h1>
        <p className="mt-1 max-w-2xl text-sm text-muted">
          Alertas, webhooks de ciclo de vida, marca de tus enlaces y datos de tu organización.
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

      {tab === "alerts" && (
        <div className="mt-4 grid gap-4 lg:grid-cols-[1fr_380px]">
          <div className="space-y-4">
            <div className="card p-5">
              <div className="flex items-center justify-between gap-3">
                <div>
                  <h2 className="text-sm font-semibold">Idioma de las alertas</h2>
                  <p className="text-xs text-muted">Aplica a todos los destinos de esta cuenta.</p>
                </div>
                <select
                  className="input w-32"
                  value={alertLocale}
                  onChange={(e) => {
                    setAlertLocale(e.target.value);
                    void saveSettings({ alertLocale: e.target.value });
                  }}
                >
                  <option value="es">Español</option>
                  <option value="en">English</option>
                </select>
              </div>
            </div>

            <div className="card overflow-hidden">
              <div className="border-b border-border px-5 py-3">
                <h2 className="text-sm font-semibold">Destinos</h2>
                <p className="text-xs text-muted">
                  Recibe alertas de caídas, calidad y tokens en Slack o en un webhook propio.
                </p>
              </div>
              {!data?.destinations.length ? (
                <p className="px-5 py-10 text-center text-sm text-muted">Aún no hay destinos.</p>
              ) : (
                <ul className="divide-y divide-border">
                  {data.destinations.map((d) => (
                    <li key={d.id} className="flex flex-wrap items-center justify-between gap-3 px-5 py-3.5">
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <p className="text-sm font-medium">
                            {d.label || (d.type === "slack" ? "Slack" : "Webhook")}
                          </p>
                          <span className={`badge ${d.active ? "border-emerald-200 bg-emerald-50 text-emerald-700" : "border-border bg-surface-2 text-muted"}`}>
                            {d.active ? "Activo" : "Pausado"}
                          </span>
                        </div>
                        <p className="truncate text-xs text-muted">{d.host}</p>
                      </div>
                      <div className="flex shrink-0 items-center gap-1">
                        <button className="btn-ghost h-8 px-2 text-xs" onClick={() => testDestination(d.id)}>
                          <Send className="size-3.5" />
                          Probar
                        </button>
                        <button
                          className="btn-ghost h-8 px-2 text-xs"
                          onClick={() => toggleDestination(d.id, !d.active)}
                        >
                          {d.active ? "Pausar" : "Activar"}
                        </button>
                        <button
                          className="grid size-8 place-items-center rounded-lg text-muted hover:bg-red-50 hover:text-red-600"
                          onClick={() => deleteDestination(d.id)}
                          aria-label="Eliminar destino"
                        >
                          <Trash2 className="size-4" />
                        </button>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>

          <form onSubmit={addDestination} className="card h-fit space-y-3 p-5">
            <div className="flex items-center gap-2">
              <Plus className="size-4 text-accent" />
              <h2 className="text-sm font-semibold">Añadir destino</h2>
            </div>
            <div>
              <label className="label" htmlFor="alert-type">Tipo</label>
              <select id="alert-type" className="input" value={alertType} onChange={(e) => setAlertType(e.target.value)}>
                <option value="slack">Slack</option>
                <option value="webhook">Webhook JSON</option>
              </select>
            </div>
            <div>
              <label className="label" htmlFor="alert-label">Etiqueta</label>
              <input
                id="alert-label"
                className="input"
                placeholder="Ej. Soporte"
                value={alertLabel}
                onChange={(e) => setAlertLabel(e.target.value)}
              />
            </div>
            <div>
              <label className="label" htmlFor="alert-url">URL HTTPS</label>
              <input
                id="alert-url"
                className="input"
                placeholder="https://hooks.slack.com/services/..."
                value={alertUrl}
                onChange={(e) => setAlertUrl(e.target.value)}
                required
              />
            </div>
            <button type="submit" className="btn-primary w-full" disabled={busy || !alertUrl.trim()}>
              {busy ? "Añadiendo…" : "Añadir destino"}
            </button>
            <p className="text-xs text-muted">
              Se guarda cifrado. Las alertas se envían cuando se abre una alerta nueva.
            </p>
          </form>
        </div>
      )}

      {tab === "webhooks" && (
        <div className="mt-4 grid gap-4 lg:grid-cols-[1fr_380px]">
          <div className="space-y-4">
            <form onSubmit={saveLifecycle} className="card space-y-3 p-5">
              <div>
                <h2 className="text-sm font-semibold">Webhook de ciclo de vida</h2>
                <p className="text-xs text-muted">
                  Eventos firmados con HMAC: conexión creada, calidad, alertas y heartbeat.
                </p>
              </div>
              <div>
                <label className="label" htmlFor="lifecycle-url">URL HTTPS</label>
                <input
                  id="lifecycle-url"
                  className="input"
                  placeholder="https://tu-app.com/webhooks/coexis"
                  value={lifecycleUrl}
                  onChange={(e) => setLifecycleUrl(e.target.value)}
                />
              </div>
              <div className="flex flex-wrap gap-2">
                <button type="submit" className="btn-primary" disabled={busy}>
                  {busy ? "Guardando…" : "Guardar"}
                </button>
                <button type="button" className="btn-ghost" onClick={testLifecycle} disabled={!data?.settings.lifecycleUrl}>
                  <Send className="size-4" />
                  Enviar prueba
                </button>
                <button type="button" className="btn-ghost" onClick={rotateSecret}>
                  <RefreshCw className="size-4" />
                  Rotar secreto
                </button>
              </div>
              {secret && (
                <div className="rounded-lg border border-amber-300 bg-amber-50 p-3">
                  <p className="text-xs font-medium text-amber-800">
                    Copia el secreto ahora. No se volverá a mostrar.
                  </p>
                  <code className="mt-2 block break-all rounded bg-white/70 p-2 text-[11px] text-amber-900">
                    {secret}
                  </code>
                  <CopyButton value={secret} />
                </div>
              )}
              <div className="rounded-lg bg-surface-2 p-3 text-[11px] text-muted">
                Firma: <code>X-Coexis-Signature-256: sha256=HMAC_SHA256(timestamp + "." + body)</code>.
                Enviamos también <code>X-Coexis-Timestamp</code> y <code>X-Coexis-Event</code>.
              </div>
            </form>

            <div className="card overflow-hidden">
              <div className="border-b border-border px-5 py-3">
                <h2 className="text-sm font-semibold">Últimas entregas</h2>
              </div>
              {!data?.deliveries.length ? (
                <p className="px-5 py-8 text-center text-sm text-muted">Aún no hay entregas.</p>
              ) : (
                <ul className="divide-y divide-border">
                  {data.deliveries.map((d) => (
                    <li key={d.id} className="flex items-center justify-between gap-3 px-5 py-3">
                      <div className="min-w-0">
                        <p className="truncate text-sm font-medium">{d.event}</p>
                        <p className="text-xs text-muted">
                          {fmt(d.createdAt)}
                          {d.responseStatus ? ` · HTTP ${d.responseStatus}` : ""}
                          {d.error ? ` · ${d.error}` : ""}
                        </p>
                      </div>
                      <span
                        className={`badge ${
                          d.status === "success"
                            ? "border-emerald-200 bg-emerald-50 text-emerald-700"
                            : d.status === "failed"
                              ? "border-red-200 bg-red-50 text-red-700"
                              : "border-border bg-surface-2 text-muted"
                        }`}
                      >
                        {d.status}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>

          <aside className="card h-fit p-5">
            <h2 className="text-sm font-semibold">Eventos</h2>
            <ul className="mt-3 space-y-2 font-mono text-[11px] text-muted">
              {["connection.connected", "alert.opened", "alert.resolved", "heartbeat", "ping"].map((e) => (
                <li key={e}>{e}</li>
              ))}
            </ul>
            <p className="mt-4 text-xs text-muted">
              Los eventos no incluyen mensajes ni tokens. Usa la API v1 para leer más detalles.
            </p>
            <Link href="/app/desarrolladores" className="btn-ghost mt-4 w-full text-xs">
              Ver API y enlaces
              <ExternalLink className="size-3.5" />
            </Link>
          </aside>
        </div>
      )}

      {tab === "brand" && (
        <div className="mt-4 grid gap-4 lg:grid-cols-[1fr_380px]">
          <form onSubmit={saveBranding} className="card space-y-3 p-5">
            <div>
              <h2 className="text-sm font-semibold">Marca de la página de registro</h2>
              <p className="text-xs text-muted">Se muestra en los enlaces de onboarding que compartes.</p>
            </div>
            <div>
              <label className="label" htmlFor="brand-name">Nombre visible</label>
              <input id="brand-name" className="input" value={brandName} onChange={(e) => setBrandName(e.target.value)} />
            </div>
            <div>
              <label className="label" htmlFor="brand-logo">Logo (URL HTTPS)</label>
              <input
                id="brand-logo"
                className="input"
                placeholder="https://tu-marca.com/logo.png"
                value={brandLogoUrl}
                onChange={(e) => setBrandLogoUrl(e.target.value)}
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="label" htmlFor="brand-color">Color del botón</label>
                <input
                  id="brand-color"
                  type="color"
                  className="input h-10 p-1"
                  value={brandColor}
                  onChange={(e) => setBrandColor(e.target.value)}
                />
              </div>
              <div>
                <label className="label" htmlFor="brand-locale">Idioma predeterminado</label>
                <select id="brand-locale" className="input" value={defaultLocale} onChange={(e) => setDefaultLocale(e.target.value)}>
                  <option value="es">Español</option>
                  <option value="en">English</option>
                </select>
              </div>
            </div>
            <div>
              <label className="label" htmlFor="brand-email">Correo de soporte</label>
              <input id="brand-email" className="input" value={supportEmail} onChange={(e) => setSupportEmail(e.target.value)} />
            </div>
            <div>
              <label className="label" htmlFor="brand-website">Sitio web</label>
              <input id="brand-website" className="input" value={website} onChange={(e) => setWebsite(e.target.value)} />
            </div>
            <div>
              <label className="label" htmlFor="brand-intro">Introducción</label>
              <textarea
                id="brand-intro"
                className="input min-h-24"
                maxLength={500}
                value={intro}
                onChange={(e) => setIntro(e.target.value)}
              />
              <p className="mt-1 text-xs text-muted">{intro.length}/500 · reemplaza el primer párrafo estándar.</p>
            </div>
            <button type="submit" className="btn-primary" disabled={busy}>
              {busy ? "Guardando…" : "Guardar marca"}
            </button>
          </form>

          <aside className="card h-fit p-5">
            <p className="text-xs font-semibold uppercase tracking-wider text-muted">Vista previa</p>
            <div className="mt-3 rounded-xl border border-border p-4">
              <div className="flex items-center gap-2">
                {brandLogoUrl ? (
                  <span
                    className="size-8 rounded-lg bg-contain bg-center bg-no-repeat"
                    style={{ backgroundImage: `url(${brandLogoUrl})` }}
                  />
                ) : (
                  <span className="grid size-8 place-items-center rounded-lg text-xs font-semibold text-white" style={{ backgroundColor: brandColor }}>
                    {(brandName || "C").slice(0, 1)}
                  </span>
                )}
                <span className="text-sm font-semibold">{brandName || "Tu marca"}</span>
              </div>
              <p className="mt-3 text-sm font-medium">Conecta tu WhatsApp Business</p>
              <p className="mt-1 text-xs text-muted">
                {intro || `${brandName || "Tu marca"} usa esta página para conectar tu número a su servicio.`}
              </p>
              <span className="mt-4 block rounded-lg px-3 py-2 text-center text-xs font-semibold text-white" style={{ backgroundColor: brandColor }}>
                Crear cuenta y continuar
              </span>
              {supportEmail && <p className="mt-3 text-[11px] text-muted">Soporte: {supportEmail}</p>}
            </div>
            <p className="mt-3 text-[11px] text-muted">
              La ventana de Meta sigue mostrando al proveedor de tecnología correspondiente.
            </p>
          </aside>
        </div>
      )}

      {tab === "org" && (
        <div className="mt-4 grid gap-4 lg:grid-cols-2">
          <div className="card p-5">
            <div className="flex items-center gap-3">
              <span className="grid size-9 place-items-center rounded-xl bg-accent-soft text-accent">
                <Building2 className="size-4" />
              </span>
              <div>
                <h2 className="font-semibold">Organización</h2>
                <p className="text-xs text-muted">Datos de la cuenta principal.</p>
              </div>
            </div>
            <dl className="mt-4 space-y-3 text-sm">
              <div className="flex justify-between gap-3">
                <dt className="text-muted">Nombre</dt>
                <dd className="font-medium">{data?.account.name || "Sin nombre"}</dd>
              </div>
              <div className="flex justify-between gap-3">
                <dt className="text-muted">Correo</dt>
                <dd className="truncate font-medium">{data?.account.email || "—"}</dd>
              </div>
              <div className="flex justify-between gap-3">
                <dt className="text-muted">Rol</dt>
                <dd className="font-medium">Administrador</dd>
              </div>
            </dl>
          </div>
          <div className="card p-5">
            <h2 className="font-semibold">Accesos</h2>
            <p className="mt-1 text-sm text-muted">
              La API, los enlaces de onboarding y las claves están en Desarrolladores.
            </p>
            <div className="mt-4 flex flex-wrap gap-2">
              <Link href="/app/desarrolladores" className="btn-primary">Desarrolladores</Link>
              <Link href="/app/cuenta" className="btn-ghost">Cuenta y pago</Link>
              <Link href="/app/ayuda" className="btn-ghost">Ayuda</Link>
            </div>
            <p className="mt-4 text-xs text-muted">
              Equipo, roles y facturación automática quedan fuera de esta versión.
            </p>
          </div>
        </div>
      )}
    </div>
  );
}
