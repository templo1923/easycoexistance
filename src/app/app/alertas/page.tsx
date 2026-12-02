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
        : "border-border bg-surface-2 text-muted";

  const label = (sev: string) =>
    sev === "critical" ? "Crítica" : sev === "warning" ? "Advertencia" : "Informativa";

  return (
    <div className="mx-auto max-w-4xl">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-semibold tracking-tight">Alertas</h1>
          <p className="mt-1 text-sm text-muted">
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
        <p className="mt-4 text-sm text-muted">Cargando…</p>
      ) : rows.length === 0 ? (
        <div className="card mt-4 p-6 text-sm text-muted">Todo en orden. No hay alertas abiertas.</div>
      ) : (
        <div className="mt-5 space-y-3">
          {rows.map((a) => (
            <div key={a.id} className="card p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="font-semibold">{a.title}</div>
                <span className={`badge ${color(a.severity)}`}>{label(a.severity)}</span>
              </div>
              <p className="mt-1 text-sm text-muted">{a.message}</p>
              {all && a.accountEmail && (
                <p className="mt-1 text-xs text-muted">Cuenta: {a.accountEmail}</p>
              )}
              <div className="mt-2 flex items-center justify-between text-xs text-muted">
                <span>{formatDate(a.createdAt)}</span>
                {a.connectionId && (
                  <Link href={`/app/conexiones/${a.connectionId}`} className="font-semibold text-accent">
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
