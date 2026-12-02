"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { AlertTriangle, BarChart3, DollarSign, MessageSquare, RefreshCw, Smartphone } from "lucide-react";

type UsageData = {
  range: { days: number; start: string; end: string };
  totals: {
    conversations: number;
    cost: number;
    connections: number;
    available: number;
    unavailable: number;
  };
  categories: Array<{ key: string; label: string; count: number; cost: number; percent: number }>;
  series: Array<{ date: string; total: number; cost: number }>;
  connections: Array<{
    id: string;
    name: string;
    phone: string | null;
    status: string | null;
    total: number;
    cost: number;
    available: boolean;
    error: string | null;
  }>;
};

const NUM = new Intl.NumberFormat("es");
const MONEY = new Intl.NumberFormat("es", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const DAY = new Intl.DateTimeFormat("es", { day: "2-digit", month: "short" });

function shortDate(value: string) {
  return DAY.format(new Date(`${value}T12:00:00Z`));
}

export default function Uso() {
  const [days, setDays] = useState(30);
  const [data, setData] = useState<UsageData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const res = await fetch(`/api/usage?days=${days}`, { cache: "no-store" });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "No se pudo cargar el uso");
      setData(json);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setLoading(false);
    }
  }, [days]);

  useEffect(() => {
    load();
  }, [load]);

  const max = useMemo(
    () => Math.max(1, ...(data?.series.map((s) => s.total) || [1])),
    [data]
  );

  const totalCategory = useMemo(
    () => (data?.categories || []).reduce((sum, c) => sum + c.count, 0),
    [data]
  );

  return (
    <div className="mx-auto max-w-6xl">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <h1 className="font-display text-2xl font-semibold tracking-tight">Uso</h1>
          <p className="mt-1 max-w-2xl text-sm text-muted">
            Conversaciones reportadas por Meta para tus números. Coexis no lee el contenido de los mensajes.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <div className="flex rounded-lg border border-border bg-surface p-1">
            {[7, 30, 90].map((d) => (
              <button
                key={d}
                type="button"
                onClick={() => setDays(d)}
                className={`rounded-md px-2.5 py-1 text-xs font-semibold transition-colors ${
                  days === d ? "bg-foreground text-background" : "text-muted hover:text-foreground"
                }`}
              >
                {d}d
              </button>
            ))}
          </div>
          <button onClick={load} className="btn-ghost h-9 px-2.5" aria-label="Actualizar">
            <RefreshCw className={`size-4 ${loading ? "animate-spin" : ""}`} />
          </button>
        </div>
      </div>

      {error && (
        <div className="mt-4 flex items-start gap-2 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">
          <AlertTriangle className="mt-0.5 size-4 shrink-0" />
          {error}
        </div>
      )}

      {loading && !data ? (
        <div className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {Array.from({ length: 4 }).map((_, i) => (
            <div key={i} className="card h-24 animate-pulse bg-surface-2/50" />
          ))}
        </div>
      ) : !data ? null : data.totals.connections === 0 ? (
        <div className="card mt-5 flex flex-col items-center px-6 py-14 text-center">
          <span className="grid size-10 place-items-center rounded-xl bg-accent-soft text-accent">
            <BarChart3 className="size-5" />
          </span>
          <h2 className="mt-3 text-sm font-medium">Todavía no hay números</h2>
          <p className="mt-1 max-w-sm text-sm text-muted">
            Conecta un número para empezar a ver conversaciones y costos reportados por Meta.
          </p>
          <Link href="/app/conectar" className="btn-primary mt-4">
            Conectar número
          </Link>
        </div>
      ) : (
        <>
          <div className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <div className="card p-4">
              <div className="flex items-center justify-between">
                <p className="text-xs font-medium text-muted">Conversaciones</p>
                <MessageSquare className="size-4 text-muted" />
              </div>
              <p className="mt-2 font-display text-2xl font-semibold">{NUM.format(data.totals.conversations)}</p>
              <p className="mt-1 text-[11px] text-muted">Últimos {data.range.days} días</p>
            </div>
            <div className="card p-4">
              <div className="flex items-center justify-between">
                <p className="text-xs font-medium text-muted">Costo reportado</p>
                <DollarSign className="size-4 text-muted" />
              </div>
              <p className="mt-2 font-display text-2xl font-semibold">${MONEY.format(data.totals.cost)}</p>
              <p className="mt-1 text-[11px] text-muted">Según Meta, no incluye impuestos</p>
            </div>
            <div className="card p-4">
              <div className="flex items-center justify-between">
                <p className="text-xs font-medium text-muted">Números con datos</p>
                <Smartphone className="size-4 text-muted" />
              </div>
              <p className="mt-2 font-display text-2xl font-semibold">
                {data.totals.available}
                <span className="text-base font-normal text-muted"> / {data.totals.connections}</span>
              </p>
              <p className="mt-1 text-[11px] text-muted">Token y permisos de Meta</p>
            </div>
            <div className="card p-4">
              <div className="flex items-center justify-between">
                <p className="text-xs font-medium text-muted">Sin datos</p>
                <AlertTriangle className="size-4 text-muted" />
              </div>
              <p className="mt-2 font-display text-2xl font-semibold">{data.totals.unavailable}</p>
              <p className="mt-1 text-[11px] text-muted">
                {data.totals.unavailable ? "Revisa la tabla inferior" : "Todo consultado"}
              </p>
            </div>
          </div>

          <div className="mt-4 grid gap-4 lg:grid-cols-[1.6fr_1fr]">
            <section className="card p-5">
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-semibold">Conversaciones por día</h2>
                <span className="text-[11px] text-muted">máx. {NUM.format(max)}</span>
              </div>
              <div className="mt-4 flex h-44 items-end gap-[3px]">
                {data.series.map((point, index) => {
                  const height = point.total ? Math.max(4, (point.total / max) * 100) : 2;
                  const showLabel = data.series.length <= 14 || index % Math.ceil(data.series.length / 7) === 0;
                  return (
                    <div key={point.date} className="group flex min-w-0 flex-1 flex-col items-center justify-end gap-1">
                      <div className="relative flex w-full flex-1 items-end">
                        <div
                          className={`w-full rounded-t-sm transition-colors ${
                            point.total ? "bg-accent group-hover:opacity-80" : "bg-surface-2"
                          }`}
                          style={{ height: `${height}%` }}
                          title={`${shortDate(point.date)}: ${NUM.format(point.total)} conversaciones`}
                        />
                      </div>
                      <span className={`h-3 text-[9px] text-muted ${showLabel ? "" : "opacity-0"}`}>
                        {showLabel ? shortDate(point.date) : ""}
                      </span>
                    </div>
                  );
                })}
              </div>
            </section>

            <section className="card p-5">
              <h2 className="text-sm font-semibold">Por categoría</h2>
              <div className="mt-4 space-y-3">
                {data.categories.map((cat) => {
                  const pct = totalCategory ? (cat.count / totalCategory) * 100 : 0;
                  return (
                    <div key={cat.key}>
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-medium">{cat.label}</span>
                        <span className="text-muted">
                          {NUM.format(cat.count)} · ${MONEY.format(cat.cost)}
                        </span>
                      </div>
                      <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-surface-2">
                        <div className="h-full rounded-full bg-accent" style={{ width: `${pct}%` }} />
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>
          </div>

          <section className="card mt-4 overflow-hidden">
            <div className="border-b border-border px-5 py-3">
              <h2 className="text-sm font-semibold">Por conexión</h2>
              <p className="text-xs text-muted">El costo es el reportado por Meta para cada número.</p>
            </div>
            <ul className="divide-y divide-border">
              {data.connections.map((c) => (
                <li key={c.id} className="flex items-center justify-between gap-4 px-5 py-3.5">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <Link href={`/app/conexiones/${c.id}`} className="truncate text-sm font-medium hover:underline">
                        {c.name}
                      </Link>
                      {!c.available && (
                        <span className="badge border-amber-200 bg-amber-50 text-amber-700">Sin datos</span>
                      )}
                    </div>
                    <p className="truncate text-xs text-muted">
                      {c.phone || "Sin número"}
                      {c.error ? ` · ${c.error}` : ""}
                    </p>
                  </div>
                  <div className="shrink-0 text-right">
                    <p className="text-sm font-medium">{NUM.format(c.total)}</p>
                    <p className="text-[11px] text-muted">${MONEY.format(c.cost)}</p>
                  </div>
                </li>
              ))}
            </ul>
          </section>

          <p className="mt-3 text-[11px] text-muted">
            Meta Conversation Analytics puede tardar en actualizar y no está disponible para todos los números o
            permisos. Los costos son informativos.
          </p>
        </>
      )}
    </div>
  );
}
