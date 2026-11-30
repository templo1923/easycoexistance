"use client";

import { useEffect, useState } from "react";

export default function PlantillasGlobal() {
  const [groups, setGroups] = useState<Array<{ id: string; name: string; templates: any[] }>>([]);
  const [loading, setLoading] = useState(true);
  const [msg, setMsg] = useState("");

  useEffect(() => {
    (async () => {
      try {
        const conns = (await fetch("/api/connections").then((r) => r.json())).data || [];
        const results = await Promise.allSettled(
          conns.map(async (c: any) => {
            const j = await fetch(`/api/connections/${c.id}/templates`).then((r) => r.json());
            return { id: c.id, name: c.displayName || c.phone || "Sin nombre", templates: j.data || [] };
          })
        );
        setGroups(
          results
            .filter((r): r is PromiseFulfilledResult<any> => r.status === "fulfilled")
            .map((r) => r.value)
        );
      } catch (e) {
        setMsg((e as Error).message);
      } finally {
        setLoading(false);
      }
    })();
  }, []);

  return (
    <div className="mx-auto max-w-5xl">
      <h1 className="text-2xl font-bold">Plantillas</h1>
      <p className="text-sm text-slate-500">Todas las plantillas, agrupadas por número.</p>
      {msg && <p className="mt-2 text-sm text-red-600">{msg}</p>}
      {loading ? (
        <p className="mt-4 text-sm text-slate-500">Cargando…</p>
      ) : groups.length === 0 ? (
        <div className="card mt-4 p-6 text-sm text-slate-600">No hay conexiones.</div>
      ) : (
        <div className="mt-5 space-y-4">
          {groups.map((g) => (
            <div key={g.id} className="card p-5">
              <div className="flex items-center justify-between">
                <h2 className="font-semibold">{g.name}</h2>
                <span className="text-xs text-slate-500">{g.templates.length} plantillas</span>
              </div>
              <div className="mt-3 divide-y divide-slate-100">
                {g.templates.map((t) => (
                  <div key={t.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
                    <div>
                      <div className="text-sm font-medium">{t.name}</div>
                      <div className="text-xs text-slate-500">{t.language} · {t.category}</div>
                    </div>
                    <span className="badge border-slate-200 bg-slate-50 text-slate-600">{t.status || "—"}</span>
                  </div>
                ))}
                {g.templates.length === 0 && <p className="py-2 text-sm text-slate-500">Sin plantillas o sin token.</p>}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
