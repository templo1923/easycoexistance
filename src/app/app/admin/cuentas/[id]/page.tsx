"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import {
  blockCodeLabel,
  formatDate,
  qualityColor,
  qualityLabel,
  sendingLabel,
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
  sendingBlockCode: string | null;
  tokenReady: boolean;
  webhookUrl: string | null;
  lastSyncedAt: string | null;
};

type Data = {
  account: { id: string; email: string | null; name: string | null; ownerUserId: string; createdAt: string };
  connections: Conn[];
  stats: { total: number; connected: number; openAlerts: number };
};

export default function AdminCuentaDetalle() {
  const params = useParams<{ id: string }>();
  const id = params.id;
  const [data, setData] = useState<Data | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    fetch(`/api/admin/accounts/${id}`)
      .then(async (r) => {
        const j = await r.json();
        if (!r.ok) throw new Error(j.error || `Error ${r.status}`);
        setData(j);
      })
      .catch((e) => setError((e as Error).message));
  }, [id]);

  if (error) return <p className="text-sm text-red-600">{error}</p>;
  if (!data) return <p className="text-sm text-slate-500">Cargando…</p>;

  const { account, connections, stats } = data;

  return (
    <div className="mx-auto max-w-6xl">
      <Link href="/app/admin" className="text-sm text-slate-500 hover:underline">← Cuentas</Link>

      <div className="mt-3 flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold">{account.name || "Sin nombre"}</h1>
          <p className="text-sm text-slate-500">{account.email || "sin correo"} · {account.id}</p>
        </div>
        <span className="badge border-slate-200 bg-slate-50 text-slate-600">Vista de soporte</span>
      </div>

      <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-4">
        <div className="card p-4"><div className="text-xs text-slate-500">Conexiones</div><div className="text-2xl font-bold">{stats.total}</div></div>
        <div className="card p-4"><div className="text-xs text-slate-500">Activas</div><div className="text-2xl font-bold">{stats.connected}</div></div>
        <div className="card p-4"><div className="text-xs text-slate-500">Alertas abiertas</div><div className="text-2xl font-bold">{stats.openAlerts}</div></div>
        <div className="card p-4"><div className="text-xs text-slate-500">Registro</div><div className="text-sm font-semibold">{formatDate(account.createdAt)}</div></div>
      </div>

      <h2 className="mt-8 text-lg font-semibold">Conexiones de esta cuenta</h2>
      {connections.length === 0 ? (
        <div className="card mt-3 p-6 text-sm text-slate-600">Este usuario aún no tiene números conectados.</div>
      ) : (
        <div className="mt-3 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {connections.map((c) => (
            <div key={c.id} className="card p-5">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="font-semibold">{c.displayName || "Sin nombre"}</div>
                  <div className="text-sm text-slate-500">{c.phone || "—"}</div>
                </div>
                <span className={`badge ${statusColor(c.status)}`}>{statusLabel(c.status)}</span>
              </div>
              <div className="mt-3 flex flex-wrap gap-2 text-xs">
                <span className={`badge ${qualityColor(c.qualityRating)}`}>Calidad: {qualityLabel(c.qualityRating)}</span>
                <span className="badge border-slate-200 bg-slate-50 text-slate-600">{tierLabel(c.messagingTier)}</span>
                <span className="badge border-slate-200 bg-slate-50 text-slate-600">{sendingLabel(c.sendingHealth)}</span>
                {c.sendingBlockCode && (
                  <span className="badge border-amber-200 bg-amber-50 text-amber-700">{blockCodeLabel(c.sendingBlockCode)}</span>
                )}
                {!c.tokenReady && <span className="badge border-amber-200 bg-amber-50 text-amber-700">Sin token</span>}
              </div>
              <div className="mt-3 text-xs text-slate-500">Última sync: {formatDate(c.lastSyncedAt)}</div>
              <Link href={`/app/conexiones/${c.id}`} className="btn-ghost mt-4 w-full">Abrir radiografía</Link>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
