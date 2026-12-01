"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { qualityColor, statusColor, statusLabel, qualityLabel, tierLabel } from "@/lib/format";

type Conn = {
  id: string;
  phone: string | null;
  displayName: string | null;
  status: string | null;
  qualityRating: string | null;
  messagingTier: string | null;
  sendingHealth: string | null;
  tokenReady: boolean;
};

type Overview = {
  total: number;
  connected: number;
  green: number;
  red: number;
  blocked: number;
  tokenMissing: number;
  openAlerts: number;
  isAdmin?: boolean;
};

export default function Inicio() {
  const [ov, setOv] = useState<Overview | null>(null);
  const [conns, setConns] = useState<Conn[]>([]);
  const [loading, setLoading] = useState(true);
  const [isAdmin, setIsAdmin] = useState(false);

  useEffect(() => {
    Promise.all([
      fetch("/api/overview").then((r) => r.json()),
      fetch("/api/connections").then((r) => r.json()),
    ])
      .then(([o, c]) => {
        setOv(o);
        setConns(c.data || []);
        setIsAdmin(!!o.isAdmin);
      })
      .finally(() => setLoading(false));
  }, []);

  const stats = [
    { label: "Conexiones", value: ov?.total ?? 0 },
    { label: "Conectadas", value: ov?.connected ?? 0 },
    { label: "Calidad verde", value: ov?.green ?? 0 },
    { label: "En rojo", value: ov?.red ?? 0 },
    { label: "Bloqueadas", value: ov?.blocked ?? 0 },
    { label: "Sin token", value: ov?.tokenMissing ?? 0 },
    { label: "Alertas abiertas", value: ov?.openAlerts ?? 0 },
  ];

  return (
    <div className="mx-auto max-w-6xl">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold">Inicio</h1>
          <p className="text-sm text-slate-500">Resumen de todas tus conexiones.</p>
        </div>
        <Link href="/app/conectar" className="btn-primary">Conectar número</Link>
      </div>

      <div className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-4">
        {stats.map((s) => (
          <div key={s.label} className="card p-4">
            <div className="text-xs font-medium uppercase tracking-wide text-slate-500">{s.label}</div>
            <div className="mt-1 text-2xl font-bold">{s.value}</div>
          </div>
        ))}
      </div>

      <div className="mt-8 flex items-center justify-between">
        <h2 className="text-lg font-semibold">Conexiones recientes</h2>
        <Link href="/app/conexiones" className="text-sm font-semibold text-emerald-700">Ver todas</Link>
      </div>

      {loading ? (
        <p className="mt-4 text-sm text-slate-500">Cargando…</p>
      ) : conns.length === 0 ? (
        <div className="card mt-4 p-6">
          <p className="text-sm text-slate-600">
            Aún no hay conexiones. {isAdmin ? "Puedes conectar un número nuevo o importar una conexión que ya exista en Easy." : "Conecta tu número de WhatsApp para empezar."}
          </p>
          <div className="mt-4 flex gap-3">
            <Link href="/app/conectar" className="btn-primary">Conectar número</Link>
            {isAdmin && <Link href="/app/conexiones" className="btn-ghost">Importar existente</Link>}
          </div>
        </div>
      ) : (
        <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {conns.slice(0, 6).map((c) => (
            <Link key={c.id} href={`/app/conexiones/${c.id}`} className="card p-4 hover:border-emerald-300">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="font-semibold">{c.displayName || c.phone || "Sin nombre"}</div>
                  <div className="text-sm text-slate-500">{c.phone || "—"}</div>
                </div>
                <span className={`badge ${statusColor(c.status)}`}>{statusLabel(c.status)}</span>
              </div>
              <div className="mt-3 flex flex-wrap gap-2 text-xs">
                <span className={`badge ${qualityColor(c.qualityRating)}`}>Calidad: {qualityLabel(c.qualityRating)}</span>
                <span className="badge border-slate-200 bg-slate-50 text-slate-600">{tierLabel(c.messagingTier)}</span>
                {!c.tokenReady && <span className="badge border-amber-200 bg-amber-50 text-amber-700">Sin token</span>}
              </div>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}
