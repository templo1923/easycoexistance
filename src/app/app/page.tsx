"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import {
  Activity,
  AlertTriangle,
  ArrowUpRight,
  CheckCircle2,
  CircleDot,
  Gauge,
  HeartPulse,
  Plus,
  Smartphone,
} from "lucide-react";
import {
  qualityColor,
  qualityLabel,
  relativeTime,
  statusColor,
  statusLabel,
  tierLabel,
} from "@/lib/format";

type Conn = {
  id: string;
  phone: string | null;
  displayName: string | null;
  status: string | null;
  qualityRating: string | null;
  messagingTier: string | null;
  sendingHealth: string | null;
  tokenReady: boolean;
  accountEmail?: string | null;
};

type Overview = {
  total: number;
  connected: number;
  green: number;
  yellow: number;
  red: number;
  blocked: number;
  tokenMissing: number;
  openAlerts: number;
};

type ActivityRow = {
  id: string;
  connectionId: string;
  type: string;
  summary: string | null;
  occurredAt: string;
  phone: string | null;
  displayName: string | null;
};

function Kpi({
  label,
  value,
  hint,
  icon: Icon,
  href,
  accent = false,
}: {
  label: string;
  value: number;
  hint: string;
  icon: React.ComponentType<{ className?: string }>;
  href: string;
  accent?: boolean;
}) {
  return (
    <Link
      href={href}
      className="card group flex flex-col justify-between p-5 transition-colors hover:border-accent/40"
    >
      <div className="flex items-start justify-between gap-3">
        <span className="text-sm font-medium text-muted">{label}</span>
        <span
          className={`grid size-8 place-items-center rounded-lg ${
            accent ? "bg-accent text-accent-foreground" : "bg-accent-soft text-accent"
          }`}
        >
          <Icon className="size-4" />
        </span>
      </div>
      <div className="mt-4">
        <div className="font-display text-3xl font-semibold tracking-tight">{value}</div>
        <div className="mt-1 flex items-center justify-between gap-2 text-xs text-muted">
          <span>{hint}</span>
          <ArrowUpRight className="size-3.5 opacity-0 transition-opacity group-hover:opacity-100" />
        </div>
      </div>
    </Link>
  );
}

function activityMeta(type: string) {
  const t = type.toLowerCase();
  if (t.includes("created")) {
    return { icon: Plus, tone: "text-accent", label: "Conexión creada" };
  }
  if (t.includes("live") || t.includes("verified")) {
    return { icon: CheckCircle2, tone: "text-emerald-500", label: "Conexión activa" };
  }
  if (t.includes("quality")) {
    return { icon: Gauge, tone: "text-amber-500", label: "Cambió la calidad" };
  }
  if (t.includes("heartbeat")) {
    return { icon: HeartPulse, tone: "text-accent", label: "Latido" };
  }
  if (t.includes("degraded") || t.includes("failed") || t.includes("banned")) {
    return { icon: AlertTriangle, tone: "text-red-500", label: "Requiere atención" };
  }
  return {
    icon: CircleDot,
    tone: "text-muted",
    label: type.replace(/[._]/g, " ").replace(/\b\w/g, (c) => c.toUpperCase()),
  };
}

function EmptyState() {
  const steps = [
    {
      title: "Conecta un número",
      body: "Abre el onboarding de Meta y registra el WhatsApp con Coexistence.",
    },
    {
      title: "Rutea los mensajes",
      body: "Define el webhook de tu CRM. Los mensajes van directo de Meta a tu sistema.",
    },
    {
      title: "Monitorea y escala",
      body: "Calidad, límite, plantillas y estado del número en un solo panel.",
    },
  ];

  return (
    <div className="card overflow-hidden">
      <div className="border-b border-border bg-surface-2/60 px-6 py-5">
        <h2 className="font-display text-lg font-semibold tracking-tight">
          Conecta tu primer número
        </h2>
        <p className="mt-1 text-sm text-muted">
          Tres pasos para un número monitoreado, sin recibir el contenido de los mensajes.
        </p>
      </div>
      <ol className="grid gap-px bg-border sm:grid-cols-3">
        {steps.map((step, index) => (
          <li key={step.title} className="bg-surface px-6 py-5">
            <span className="grid size-7 place-items-center rounded-full bg-accent-soft text-sm font-semibold text-accent">
              {index + 1}
            </span>
            <h3 className="mt-3 text-sm font-medium">{step.title}</h3>
            <p className="mt-1 text-xs leading-relaxed text-muted">{step.body}</p>
          </li>
        ))}
      </ol>
      <div className="flex flex-wrap items-center gap-2 border-t border-border px-6 py-4">
        <Link href="/app/conectar" className="btn-primary">
          Conectar número
          <ArrowUpRight className="size-4" />
        </Link>
        <Link href="/app/ayuda" className="btn-ghost">
          Cómo funciona
        </Link>
      </div>
    </div>
  );
}

export default function Inicio() {
  const [ov, setOv] = useState<Overview | null>(null);
  const [conns, setConns] = useState<Conn[]>([]);
  const [activity, setActivity] = useState<ActivityRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let alive = true;

    async function load() {
      try {
        const [overviewRes, connectionsRes, activityRes] = await Promise.all([
          fetch("/api/overview", { cache: "no-store" }),
          fetch("/api/connections", { cache: "no-store" }),
          fetch("/api/activity", { cache: "no-store" }),
        ]);
        if (!overviewRes.ok || !connectionsRes.ok) throw new Error("No se pudo cargar el resumen");
        const [overview, connections, events] = await Promise.all([
          overviewRes.json(),
          connectionsRes.json(),
          activityRes.ok ? activityRes.json() : Promise.resolve({ data: [] }),
        ]);
        if (!alive) return;
        setOv(overview);
        setConns(connections.data || []);
        setActivity(events.data || []);
        setError("");
      } catch (e) {
        if (alive) setError((e as Error).message);
      } finally {
        if (alive) setLoading(false);
      }
    }

    load();
    const timer = setInterval(() => {
      if (!document.hidden) load();
    }, 30000);
    return () => {
      alive = false;
      clearInterval(timer);
    };
  }, []);

  const total = ov?.total ?? 0;
  const connected = ov?.connected ?? 0;
  const green = ov?.green ?? 0;
  const yellow = ov?.yellow ?? 0;
  const red = ov?.red ?? 0;
  const unrated = Math.max(connected - green - yellow - red, 0);
  const attention = red + (ov?.blocked ?? 0) + (ov?.tokenMissing ?? 0);
  const rated = green + yellow + red + unrated || 1;

  return (
    <div className="mx-auto max-w-6xl">
      <div className="mb-6 flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <h1 className="font-display text-2xl font-semibold tracking-tight">Inicio</h1>
          <p className="mt-1 text-sm text-muted">Salud de tus números de WhatsApp, de un vistazo.</p>
        </div>
        <div className="flex shrink-0 flex-wrap items-center gap-2">
          <Link href="/app/conexiones" className="btn-ghost">
            Gestionar conexiones
          </Link>
          <Link href="/app/conectar" className="btn-primary">
            Conectar número
            <ArrowUpRight className="size-4" />
          </Link>
        </div>
      </div>

      {error && (
        <div className="mb-4 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700 dark:border-red-900/40 dark:bg-red-950/30 dark:text-red-400">
          {error}
        </div>
      )}

      {loading ? (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {Array.from({ length: 4 }).map((_, i) => (
            <div key={i} className="card h-28 animate-pulse bg-surface-2/60" />
          ))}
        </div>
      ) : total === 0 ? (
        <EmptyState />
      ) : (
        <>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <Kpi
              label="Conexiones"
              value={total}
              hint="números en el panel"
              icon={Smartphone}
              href="/app/conexiones"
              accent
            />
            <Kpi
              label="Activas"
              value={connected}
              hint={`${total - connected} en provisión u otro estado`}
              icon={CheckCircle2}
              href="/app/conexiones"
            />
            <Kpi
              label="Requieren atención"
              value={attention}
              hint={attention ? "calidad, bloqueo o token" : "todo saludable"}
              icon={AlertTriangle}
              href="/app/alertas"
            />
            <Kpi
              label="Alertas abiertas"
              value={ov?.openAlerts ?? 0}
              hint={ov?.openAlerts ? "revisa las alertas" : "sin pendientes"}
              icon={Activity}
              href="/app/alertas"
            />
          </div>

          <div className="card mt-6 p-5">
            <div className="mb-3 flex items-center justify-between">
              <h2 className="text-sm font-medium">Distribución de calidad</h2>
              <span className="text-xs text-muted">
                {connected} {connected === 1 ? "número activo" : "números activos"}
              </span>
            </div>
            {connected === 0 ? (
              <p className="py-2 text-sm text-muted">
                Aún no hay números activos. La calidad aparece cuando una conexión queda activa.
              </p>
            ) : (
              <>
                <div className="flex h-2.5 w-full overflow-hidden rounded-full bg-surface-2">
                  {green > 0 && (
                    <div className="bg-emerald-500" style={{ width: `${(green / rated) * 100}%` }} />
                  )}
                  {yellow > 0 && (
                    <div className="bg-amber-500" style={{ width: `${(yellow / rated) * 100}%` }} />
                  )}
                  {red > 0 && (
                    <div className="bg-red-500" style={{ width: `${(red / rated) * 100}%` }} />
                  )}
                  {unrated > 0 && (
                    <div className="bg-border" style={{ width: `${(unrated / rated) * 100}%` }} />
                  )}
                </div>
                <div className="mt-3 flex flex-wrap gap-x-5 gap-y-1.5 text-xs text-muted">
                  <Legend color="bg-emerald-500" label="Alta" value={green} />
                  <Legend color="bg-amber-500" label="Media" value={yellow} />
                  <Legend color="bg-red-500" label="Baja" value={red} />
                  <Legend color="bg-border" label="Sin calificar" value={unrated} />
                </div>
              </>
            )}
          </div>

          <div className="mt-6 grid gap-6 lg:grid-cols-5">
            <div className="card overflow-hidden lg:col-span-3">
              <div className="flex items-center justify-between border-b border-border px-5 py-3">
                <h2 className="text-sm font-medium">Conexiones recientes</h2>
                <Link href="/app/conexiones" className="text-xs font-medium text-accent hover:underline">
                  Ver todas
                </Link>
              </div>
              <ul className="divide-y divide-border">
                {conns.slice(0, 6).map((c) => (
                  <li key={c.id}>
                    <Link
                      href={`/app/conexiones/${c.id}`}
                      className="flex items-center justify-between gap-3 px-5 py-3 hover:bg-surface-2"
                    >
                      <div className="min-w-0">
                        <div className="truncate text-sm font-medium">
                          {c.displayName || c.phone || "Sin nombre"}
                        </div>
                        <div className="truncate text-xs text-muted">
                          {c.phone || "—"} · {tierLabel(c.messagingTier)}
                        </div>
                      </div>
                      <div className="flex shrink-0 items-center gap-2">
                        <span className={`badge ${qualityColor(c.qualityRating)}`}>
                          {qualityLabel(c.qualityRating)}
                        </span>
                        <span className={`badge ${statusColor(c.status)}`}>{statusLabel(c.status)}</span>
                        <ArrowUpRight className="size-4 text-muted" />
                      </div>
                    </Link>
                  </li>
                ))}
              </ul>
            </div>

            <div className="card overflow-hidden lg:col-span-2">
              <div className="border-b border-border px-5 py-3">
                <h2 className="text-sm font-medium">Actividad reciente</h2>
              </div>
              {activity.length === 0 ? (
                <p className="px-5 py-10 text-center text-sm text-muted">
                  Sin actividad todavía. Los eventos aparecen aquí cuando cambian tus conexiones.
                </p>
              ) : (
                <ul className="divide-y divide-border">
                  {activity.slice(0, 7).map((event) => {
                    const meta = activityMeta(event.type);
                    const Icon = meta.icon;
                    const target = event.displayName || event.phone || event.summary;
                    return (
                      <li key={event.id} className="flex items-start gap-3 px-5 py-3">
                        <Icon className={`mt-0.5 size-4 shrink-0 ${meta.tone}`} />
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-sm">
                            {meta.label}
                            {target && <span className="ml-1.5 text-muted">· {target}</span>}
                          </p>
                          <p className="text-xs text-muted">{relativeTime(event.occurredAt)}</p>
                        </div>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>
          </div>
        </>
      )}
    </div>
  );
}

function Legend({ color, label, value }: { color: string; label: string; value: number }) {
  return (
    <span className="inline-flex items-center gap-1.5">
      <span className={`size-2 rounded-full ${color}`} />
      {label}
      <span className="font-medium text-foreground">{value}</span>
    </span>
  );
}
