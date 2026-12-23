"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { ArrowUpRight, Search, Smartphone } from "lucide-react";
import {
  blockCodeLabel,
  qualityColor,
  qualityLabel,
  sendingLabel,
  statusColor,
  statusLabel,
  tierLabel,
} from "@/lib/format";

type Conn = {
  id: string;
  provider?: string;
  phone: string | null;
  displayName: string | null;
  status: string | null;
  qualityRating: string | null;
  messagingTier: string | null;
  sendingHealth: string | null;
  sendingBlockCode: string | null;
  tokenReady: boolean;
  webhookUrl: string | null;
  externalRef: string;
  accountEmail?: string | null;
  accountName?: string | null;
};

type Filter = "all" | "active" | "attention" | "token";

export default function Conexiones() {
  const [conns, setConns] = useState<Conn[]>([]);
  const [loading, setLoading] = useState(true);
  const [msg, setMsg] = useState("");
  const [isAdmin, setIsAdmin] = useState(false);
  const [all, setAll] = useState(false);
  const [filter, setFilter] = useState<Filter>("all");
  const [query, setQuery] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    const r = await fetch(`/api/connections${all ? "?scope=all" : ""}`).then((x) => x.json());
    setConns(r.data || []);
    setIsAdmin(!!r.isAdmin);
    setLoading(false);
  }, [all]);

  useEffect(() => {
    load();
  }, [load]);

  async function adopt() {
    setMsg("Importando…");
    const r = await fetch("/api/connections/adopt", { method: "POST" });
    const j = await r.json();
    if (!r.ok) {
      setMsg(`Error: ${j.error}`);
      return;
    }
    setMsg(`Importadas: ${j.imported}`);
    await load();
  }

  const stats = useMemo(() => {
    const active = conns.filter((c) => c.status === "connected").length;
    const token = conns.filter((c) => !c.tokenReady).length;
    const attention = conns.filter(
      (c) =>
        c.status !== "connected" ||
        c.qualityRating === "RED" ||
        c.qualityRating === "YELLOW" ||
        !!c.sendingBlockCode
    ).length;
    return { active, token, attention };
  }, [conns]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return conns.filter((c) => {
      const matchesQuery =
        !q ||
        [c.displayName, c.phone, c.externalRef, c.accountEmail, c.accountName]
          .filter(Boolean)
          .join(" ")
          .toLowerCase()
          .includes(q);

      if (!matchesQuery) return false;
      if (filter === "active") return c.status === "connected";
      if (filter === "token") return !c.tokenReady;
      if (filter === "attention")
        return (
          c.status !== "connected" ||
          c.qualityRating === "RED" ||
          c.qualityRating === "YELLOW" ||
          !!c.sendingBlockCode
        );
      return true;
    });
  }, [conns, filter, query]);

  const tabs: { key: Filter; label: string; count: number }[] = [
    { key: "all", label: "Todas", count: conns.length },
    { key: "active", label: "Activas", count: stats.active },
    { key: "attention", label: "Atención", count: stats.attention },
    { key: "token", label: "Sin token", count: stats.token },
  ];

  return (
    <div className="mx-auto max-w-6xl">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <h1 className="font-display text-2xl font-semibold tracking-tight">Conexiones</h1>
          <p className="mt-1 text-sm text-muted">
            {all ? "Todas las cuentas del panel (admin)." : "Tus números de WhatsApp y su salud."}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {isAdmin && (
            <button onClick={() => setAll((v) => !v)} className="btn-ghost">
              {all ? "Ver solo mías" : "Ver todas las cuentas"}
            </button>
          )}
          <button onClick={adopt} className="btn-ghost">
            Importar existente
          </button>
          <Link href="/app/conectar" className="btn-primary">
            Conectar número
            <ArrowUpRight className="size-4" />
          </Link>
        </div>
      </div>

      {msg && <p className="mt-3 text-sm text-muted">{msg}</p>}

      <div className="mt-6 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-wrap gap-2">
          {tabs.map((tab) => (
            <button
              key={tab.key}
              type="button"
              onClick={() => setFilter(tab.key)}
              className={`rounded-full px-3 py-1.5 text-xs font-semibold transition-colors ${
                filter === tab.key
                  ? "bg-foreground text-background"
                  : "bg-surface-2 text-muted hover:text-foreground"
              }`}
            >
              {tab.label} ({tab.count})
            </button>
          ))}
        </div>
        <div className="relative w-full sm:w-64">
          <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted" />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Buscar número, nombre o ref…"
            className="input pl-9"
          />
        </div>
      </div>

      {loading ? (
        <div className="card mt-4 divide-y divide-border overflow-hidden">
          {Array.from({ length: 4 }).map((_, i) => (
            <div key={i} className="h-20 animate-pulse bg-surface-2/50" />
          ))}
        </div>
      ) : filtered.length === 0 ? (
        <div className="card mt-4 flex flex-col items-center justify-center px-6 py-14 text-center">
          <span className="grid size-10 place-items-center rounded-xl bg-accent-soft text-accent">
            <Smartphone className="size-5" />
          </span>
          <h2 className="mt-3 text-sm font-medium">
            {conns.length === 0 ? "Aún no hay conexiones" : "No hay conexiones con ese filtro"}
          </h2>
          <p className="mt-1 max-w-sm text-sm text-muted">
            {conns.length === 0
              ? "Conecta tu primer número de WhatsApp para empezar a monitorearlo."
              : "Prueba con otro filtro o limpia la búsqueda."}
          </p>
          {conns.length === 0 && (
            <Link href="/app/conectar" className="btn-primary mt-4">
              Conectar número
              <ArrowUpRight className="size-4" />
            </Link>
          )}
        </div>
      ) : (
        <div className="card mt-4 overflow-hidden">
          <div className="hidden grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)_minmax(0,1fr)_auto] gap-4 border-b border-border px-5 py-2.5 text-[11px] font-semibold uppercase tracking-wider text-muted lg:grid">
            <span>Número</span>
            <span>Salud</span>
            <span>Webhook</span>
            <span className="text-right">Estado</span>
          </div>
          <ul className="divide-y divide-border">
            {filtered.map((c) => (
              <li key={c.id}>
                <Link
                  href={`/app/conexiones/${c.id}`}
                  className="grid gap-3 px-5 py-4 transition-colors hover:bg-surface-2 lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)_minmax(0,1fr)_auto] lg:items-center lg:gap-4"
                >
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="truncate text-sm font-medium">
                        {c.displayName || "Sin nombre"}
                      </span>
                      <span
                        className={`badge ${
                          c.provider === "openbsp"
                            ? "border-violet-200 bg-violet-50 text-violet-700"
                            : "border-sky-200 bg-sky-50 text-sky-700"
                        }`}
                      >
                        {c.provider === "openbsp" ? "OpenBSP" : "Easy"}
                      </span>
                    </div>
                    <div className="truncate text-xs text-muted">{c.phone || "—"}</div>
                    {all && (
                      <div className="truncate text-xs text-muted">
                        {c.accountEmail || c.accountName || "—"}
                      </div>
                    )}
                  </div>

                  <div className="flex flex-wrap gap-1.5">
                    <span className={`badge ${qualityColor(c.qualityRating)}`}>
                      {qualityLabel(c.qualityRating)}
                    </span>
                    <span className="badge border-border bg-surface-2 text-muted">
                      {tierLabel(c.messagingTier)}
                    </span>
                    {c.sendingHealth && c.sendingHealth !== "AVAILABLE" && (
                      <span className="badge border-amber-200 bg-amber-50 text-amber-700">
                        {sendingLabel(c.sendingHealth)}
                      </span>
                    )}
                    {c.sendingBlockCode && (
                      <span className="badge border-red-200 bg-red-50 text-red-700">
                        {blockCodeLabel(c.sendingBlockCode)}
                      </span>
                    )}
                    {!c.tokenReady && (
                      <span className="badge border-amber-200 bg-amber-50 text-amber-700">Sin token</span>
                    )}
                  </div>

                  <div className="min-w-0 text-xs text-muted">
                    <div className="truncate">{c.webhookUrl || "Sin webhook"}</div>
                    <div className="truncate text-[11px] opacity-70">{c.externalRef}</div>
                  </div>

                  <div className="flex items-center justify-between gap-3 lg:justify-end">
                    <span className={`badge ${statusColor(c.status)}`}>{statusLabel(c.status)}</span>
                    <ArrowUpRight className="size-4 text-muted" />
                  </div>
                </Link>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
