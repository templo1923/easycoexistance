"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { formatDate } from "@/lib/format";
import { AdminTabs } from "./tabs";

type Row = {
  id: string;
  email: string | null;
  name: string | null;
  ownerUserId: string;
  createdAt: string;
  connections: number;
  connected: number;
  openAlerts: number;
  lastSyncedAt: string | null;
};

type Filter = "all" | "with" | "without";

export default function AdminCuentas() {
  const [rows, setRows] = useState<Row[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [q, setQ] = useState("");
  const [filter, setFilter] = useState<Filter>("all");

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    const r = await fetch("/api/admin/accounts");
    const j = await r.json().catch(() => ({}));
    if (!r.ok) {
      setError(j.error || `Error ${r.status}`);
      setRows([]);
    } else {
      setRows(j.data || []);
    }
    setLoading(false);
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const filtered = useMemo(() => {
    const term = q.trim().toLowerCase();
    return rows.filter((r) => {
      if (filter === "with" && r.connections === 0) return false;
      if (filter === "without" && r.connections > 0) return false;
      if (!term) return true;
      return (
        (r.email || "").toLowerCase().includes(term) ||
        (r.name || "").toLowerCase().includes(term) ||
        r.id.toLowerCase().includes(term) ||
        r.ownerUserId.toLowerCase().includes(term)
      );
    });
  }, [rows, q, filter]);

  const totals = useMemo(
    () => ({
      cuentas: rows.length,
      con: rows.filter((r) => r.connections > 0).length,
      sin: rows.filter((r) => r.connections === 0).length,
      conexiones: rows.reduce((a, r) => a + r.connections, 0),
    }),
    [rows]
  );

  return (
    <div className="mx-auto max-w-6xl">
      <AdminTabs active="cuentas" />
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold">Admin · Cuentas</h1>
          <p className="text-sm text-slate-500">Usuarios registrados, con y sin números conectados.</p>
        </div>
        <button onClick={load} className="btn-ghost">Refrescar</button>
      </div>

      <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-4">
        <div className="card p-4"><div className="text-xs text-slate-500">Cuentas</div><div className="text-2xl font-bold">{totals.cuentas}</div></div>
        <div className="card p-4"><div className="text-xs text-slate-500">Con conexiones</div><div className="text-2xl font-bold">{totals.con}</div></div>
        <div className="card p-4"><div className="text-xs text-slate-500">Sin conexiones</div><div className="text-2xl font-bold">{totals.sin}</div></div>
        <div className="card p-4"><div className="text-xs text-slate-500">Conexiones totales</div><div className="text-2xl font-bold">{totals.conexiones}</div></div>
      </div>

      <div className="mt-5 flex flex-wrap items-center gap-2">
        <input
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="Buscar por correo, nombre o ID…"
          className="input max-w-sm"
        />
        {([
          ["all", "Todas"],
          ["with", "Con conexiones"],
          ["without", "Sin conexiones"],
        ] as const).map(([k, label]) => (
          <button
            key={k}
            onClick={() => setFilter(k)}
            className={`rounded-full px-3 py-1.5 text-xs font-bold ${
              filter === k ? "bg-slate-900 text-white" : "bg-slate-100 text-slate-600"
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {error && <p className="mt-4 text-sm text-red-600">{error}</p>}
      {loading ? (
        <p className="mt-4 text-sm text-slate-500">Cargando…</p>
      ) : filtered.length === 0 ? (
        <div className="card mt-4 p-6 text-sm text-slate-600">No hay cuentas con ese filtro.</div>
      ) : (
        <div className="mt-5 overflow-x-auto">
          <table className="w-full min-w-[720px] text-left text-sm">
            <thead>
              <tr className="border-b border-slate-200 text-xs uppercase tracking-wide text-slate-500">
                <th className="py-2 pr-4">Cuenta</th>
                <th className="py-2 pr-4">Conexiones</th>
                <th className="py-2 pr-4">Alertas</th>
                <th className="py-2 pr-4">Última sync</th>
                <th className="py-2 pr-4">Registro</th>
                <th className="py-2" />
              </tr>
            </thead>
            <tbody>
              {filtered.map((r) => (
                <tr key={r.id} className="border-b border-slate-100">
                  <td className="py-3 pr-4">
                    <div className="font-semibold">{r.name || "Sin nombre"}</div>
                    <div className="text-xs text-slate-500">{r.email || "sin correo"}</div>
                  </td>
                  <td className="py-3 pr-4">
                    {r.connections === 0 ? (
                      <span className="badge border-amber-200 bg-amber-50 text-amber-700">Sin conexiones</span>
                    ) : (
                      <span className="badge border-emerald-200 bg-emerald-50 text-emerald-700">
                        {r.connected} activas / {r.connections}
                      </span>
                    )}
                  </td>
                  <td className="py-3 pr-4">
                    {r.openAlerts > 0 ? (
                      <span className="badge border-red-200 bg-red-50 text-red-700">{r.openAlerts}</span>
                    ) : (
                      <span className="text-slate-400">—</span>
                    )}
                  </td>
                  <td className="py-3 pr-4 text-slate-600">{formatDate(r.lastSyncedAt)}</td>
                  <td className="py-3 pr-4 text-slate-600">{formatDate(r.createdAt)}</td>
                  <td className="py-3 text-right">
                    <Link href={`/app/admin/cuentas/${r.id}`} className="btn-ghost">Ver panel</Link>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
