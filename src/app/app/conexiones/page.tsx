"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { qualityColor, qualityLabel, statusColor, statusLabel, tierLabel, sendingLabel, blockCodeLabel } from "@/lib/format";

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
  externalRef: string;
  accountEmail?: string | null;
  accountName?: string | null;
};

export default function Conexiones() {
  const [conns, setConns] = useState<Conn[]>([]);
  const [loading, setLoading] = useState(true);
  const [msg, setMsg] = useState("");
  const [isAdmin, setIsAdmin] = useState(false);
  const [all, setAll] = useState(false);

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

  return (
    <div className="mx-auto max-w-6xl">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold">Conexiones</h1>
          <p className="text-sm text-slate-500">
            {all ? "Todas las cuentas (admin)." : "Un número por tarjeta. Entra para ver la radiografía."}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {isAdmin && (
            <button onClick={() => setAll((v) => !v)} className="btn-ghost">
              {all ? "Ver solo mías" : "Ver todas las cuentas"}
            </button>
          )}
          <button onClick={adopt} className="btn-ghost">Importar existente</button>
          <Link href="/app/conectar" className="btn-primary">Conectar número</Link>
        </div>
      </div>

      {msg && <p className="mt-3 text-sm text-slate-600">{msg}</p>}

      {loading ? (
        <p className="mt-6 text-sm text-slate-500">Cargando…</p>
      ) : conns.length === 0 ? (
        <div className="card mt-6 p-6 text-sm text-slate-600">No hay conexiones todavía.</div>
      ) : (
        <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {conns.map((c) => (
            <div key={c.id} className="card p-5">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="font-semibold">{c.displayName || "Sin nombre"}</div>
                  <div className="text-sm text-slate-500">{c.phone || "—"}</div>
                </div>
                <span className={`badge ${statusColor(c.status)}`}>{statusLabel(c.status)}</span>
              </div>
              {all && (
                <div className="mt-1 truncate text-xs text-slate-400">
                  Cuenta: {c.accountEmail || c.accountName || "—"}
                </div>
              )}
              <div className="mt-3 flex flex-wrap gap-2 text-xs">
                <span className={`badge ${qualityColor(c.qualityRating)}`}>Calidad: {qualityLabel(c.qualityRating)}</span>
                <span className="badge border-slate-200 bg-slate-50 text-slate-600">{tierLabel(c.messagingTier)}</span>
                <span className="badge border-slate-200 bg-slate-50 text-slate-600">{sendingLabel(c.sendingHealth)}</span>
                {c.sendingBlockCode && (
                  <span className="badge border-amber-200 bg-amber-50 text-amber-700">{blockCodeLabel(c.sendingBlockCode)}</span>
                )}
                {!c.tokenReady && <span className="badge border-amber-200 bg-amber-50 text-amber-700">Sin token</span>}
              </div>
              <div className="mt-3 truncate text-xs text-slate-500">Webhook: {c.webhookUrl || "sin definir"}</div>
              <Link href={`/app/conexiones/${c.id}`} className="btn-ghost mt-4 w-full">Ver radiografía</Link>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
