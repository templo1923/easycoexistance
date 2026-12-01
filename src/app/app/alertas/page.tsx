"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { formatDate } from "@/lib/format";

export default function Alertas() {
  const [rows, setRows] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [isAdmin, setIsAdmin] = useState(false);
  const [all, setAll] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    const j = await fetch(`/api/alerts${all ? "?scope=all" : ""}`).then((r) => r.json());
    setRows(j.data || []);
    setIsAdmin(!!j.isAdmin);
    setLoading(false);
  }, [all]);

  useEffect(() => {
    load();
  }, [load]);

  const color = (sev: string) =>
    sev === "critical"
      ? "border-red-200 bg-red-50 text-red-700"
      : sev === "warning"
        ? "border-amber-200 bg-amber-50 text-amber-700"
        : "border-slate-200 bg-slate-50 text-slate-600";

  return (
    <div className="mx-auto max-w-4xl">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold">Alertas</h1>
          <p className="text-sm text-slate-500">
            {all ? "Problemas activos de todas las cuentas (admin)." : "Problemas activos de todas tus conexiones."}
          </p>
        </div>
        {isAdmin && (
          <button onClick={() => setAll((v) => !v)} className="btn-ghost">
            {all ? "Ver solo mías" : "Ver todas las cuentas"}
          </button>
        )}
      </div>

      {loading ? (
        <p className="mt-4 text-sm text-slate-500">Cargando…</p>
      ) : rows.length === 0 ? (
        <div className="card mt-4 p-6 text-sm text-slate-600">Todo en orden. No hay alertas abiertas.</div>
      ) : (
        <div className="mt-5 space-y-3">
          {rows.map((a) => (
            <div key={a.id} className="card p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="font-semibold">{a.title}</div>
                <span className={`badge ${color(a.severity)}`}>{a.severity}</span>
              </div>
              <p className="mt-1 text-sm text-slate-600">{a.message}</p>
              {all && a.accountEmail && (
                <p className="mt-1 text-xs text-slate-400">Cuenta: {a.accountEmail}</p>
              )}
              <div className="mt-2 flex items-center justify-between text-xs text-slate-400">
                <span>{formatDate(a.createdAt)}</span>
                {a.connectionId && (
                  <Link href={`/app/conexiones/${a.connectionId}`} className="font-semibold text-emerald-700">
                    Ver conexión
                  </Link>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
