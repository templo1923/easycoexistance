"use client";

import { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { useParams, useSearchParams } from "next/navigation";

function ReturnInner() {
  const params = useSearchParams();
  const route = useParams<{ token: string }>();
  const token = route.token;
  const [state, setState] = useState<"loading" | "ok" | "error">("loading");
  const [message, setMessage] = useState("");
  const [connectionId, setConnectionId] = useState<string | null>(null);

  useEffect(() => {
    const session = params.get("session") || "";
    const connection_id = params.get("connection_id") || "";
    const status = params.get("status") || "";
    if (!token) return;
    if (!session) {
      setState("error");
      setMessage("No llegó el parámetro session.");
      return;
    }
    if (status === "cancelled") {
      setState("error");
      setMessage("La conexión fue cancelada.");
      return;
    }

    fetch(`/api/onboarding/${token}/finalize`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ session, connection_id }),
    })
      .then(async (r) => {
        const j = await r.json();
        if (!r.ok) throw new Error(j.error || "No se pudo finalizar");
        setConnectionId(j.connectionId);
        setState("ok");
      })
      .catch((e) => {
        setState("error");
        setMessage((e as Error).message);
      });
  }, [params, token]);

  return (
    <div className="min-h-screen bg-background">
      <header className="border-b border-border">
        <div className="mx-auto flex h-16 max-w-5xl items-center px-4">
          <Link href="/" className="font-display text-lg font-semibold tracking-tight">
            coexis
          </Link>
        </div>
      </header>
      <main className="mx-auto max-w-xl px-4 py-12">
        <div className="card p-8 text-center">
          {state === "loading" && <p className="text-muted">Finalizando conexión…</p>}
          {state === "ok" && (
            <>
              <h1 className="font-display text-2xl font-semibold text-accent">Conexión lista</h1>
              <p className="mt-2 text-sm text-muted">
                El número quedó registrado y los mensajes llegarán al webhook de tu panel.
              </p>
              <Link
                href={connectionId ? `/app/conexiones/${connectionId}` : "/app/conexiones"}
                className="btn-primary mt-5"
              >
                Ver mi conexión
              </Link>
            </>
          )}
          {state === "error" && (
            <>
              <h1 className="font-display text-xl font-semibold text-red-600">No se pudo completar</h1>
              <p className="mt-2 text-sm text-muted">{message}</p>
              <Link href={`/onboarding/${token}`} className="btn-ghost mt-4">
                Intentar de nuevo
              </Link>
            </>
          )}
        </div>
      </main>
    </div>
  );
}

export default function OnboardingReturn() {
  return (
    <Suspense fallback={<p className="text-sm text-muted">Cargando…</p>}>
      <ReturnInner />
    </Suspense>
  );
}
