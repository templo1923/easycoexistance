"use client";

import { useCallback, useEffect, useState } from "react";
import { templateStatusColor, templateStatusLabel } from "@/lib/format";

type Group = { id: string; name: string; phone: string | null; templates: any[] };

function phoneKey(phone: string | null) {
  return (phone || "").replace(/\D/g, "");
}

export default function PlantillasGlobal() {
  const [groups, setGroups] = useState<Group[]>([]);
  const [loading, setLoading] = useState(true);
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const conns = (await fetch("/api/connections").then((r) => r.json())).data || [];
      const results = await Promise.allSettled(
        conns.map(async (c: any) => {
          const j = await fetch(`/api/connections/${c.id}/templates`).then((r) => r.json());
          return {
            id: c.id,
            name: c.displayName || c.phone || "Sin nombre",
            phone: c.phone || null,
            templates: [...(j.data || [])].sort((a: any, b: any) =>
              a.name === b.name ? a.language.localeCompare(b.language) : a.name.localeCompare(b.name)
            ),
          };
        })
      );
      setGroups(
        results
          .filter((r): r is PromiseFulfilledResult<Group> => r.status === "fulfilled")
          .map((r) => r.value)
          .sort((a, b) => phoneKey(a.phone).localeCompare(phoneKey(b.phone)))
      );
    } catch (e) {
      setMsg((e as Error).message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  async function remove(connId: string, t: any) {
    if (!window.confirm(`¿Eliminar la plantilla "${t.name}" (${t.language}) en Meta? Es definitivo.`)) return;
    setBusy(t.id);
    setMsg("");
    try {
      const r = await fetch(
        `/api/connections/${connId}/templates/${encodeURIComponent(t.name)}?language=${encodeURIComponent(t.language)}`,
        { method: "DELETE" }
      );
      const j = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(j.error || `Error ${r.status}`);
      await load();
    } catch (e) {
      setMsg((e as Error).message);
    } finally {
      setBusy(null);
    }
  }

  return (
    <div className="mx-auto max-w-5xl">
      <h1 className="font-display text-2xl font-semibold tracking-tight">Plantillas</h1>
      <p className="mt-1 text-sm text-muted">Todas las plantillas, agrupadas por número.</p>
      {msg && <p className="mt-2 text-sm text-red-600">{msg}</p>}
      {loading ? (
        <p className="mt-4 text-sm text-muted">Cargando…</p>
      ) : groups.length === 0 ? (
        <div className="card mt-4 p-6 text-sm text-muted">No hay conexiones.</div>
      ) : (
        <div className="mt-5 space-y-4">
          {groups.map((g) => (
            <div key={g.id} className="card p-5">
              <div className="flex items-center justify-between">
                <h2 className="font-semibold">
                  {g.name} {g.phone ? <span className="font-normal text-muted">· {g.phone}</span> : null}
                </h2>
                <span className="text-xs text-muted">{g.templates.length} plantillas</span>
              </div>
              <div className="mt-3 divide-y divide-border">
                {g.templates.map((t) => (
                  <div key={t.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
                    <div>
                      <div className="text-sm font-medium">{t.name}</div>
                      <div className="text-xs text-muted">{t.language} · {t.category}</div>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className={`badge ${templateStatusColor(t.status)}`}>
                        {templateStatusLabel(t.status)}
                      </span>
                      <button
                        onClick={() => remove(g.id, t)}
                        disabled={busy === t.id}
                        className="text-xs font-semibold text-red-600 hover:underline disabled:opacity-50"
                      >
                        {busy === t.id ? "Eliminando…" : "Eliminar"}
                      </button>
                    </div>
                  </div>
                ))}
                {g.templates.length === 0 && <p className="py-2 text-sm text-muted">Sin plantillas o sin token.</p>}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
