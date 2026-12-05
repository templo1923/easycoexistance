"use client";

import { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";

function ReturnInner() {
  const params = useSearchParams();
  const [state, setState] = useState<"loading" | "ok" | "error">("loading");
  const [message, setMessage] = useState("");
  const [connectionId, setConnectionId] = useState<string | null>(null);

  useEffect(() => {
    const session = params.get("session") || "";
    const connection_id = params.get("connection_id") || "";
    const external_ref = params.get("external_ref") || "";
    const status = params.get("status") || "";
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
    const verify = sessionStorage.getItem(`ec_verify:${external_ref}`) || "";
    const webhookUrl = sessionStorage.getItem(`ec_webhook:${external_ref}`) || "";
    if (!verify) {
      setState("error");
      setMessage("No encontramos el verify token. Vuelve a iniciar la conexión desde el mismo navegador.");
      return;
    }
    fetch("/api/connect/finalize", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        session,
        connection_id,
        external_ref,
        webhook_url: webhookUrl,
        webhook_verify_token: verify,
      }),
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
  }, [params]);

  return (
    <div className="mx-auto max-w-xl">
      <div className="card p-6 text-center">
        {state === "loading" && <p className="text-muted">Finalizando conexión…</p>}
        {state === "ok" && (
          <>
            <h1 className="font-display text-xl font-semibold text-accent">Conexión lista</h1>
            <p className="mt-2 text-sm text-muted">
              El número quedó registrado y los mensajes llegarán al webhook de tu panel.
            </p>
            <Link href={connectionId ? `/app/conexiones/${connectionId}` : "/app/conexiones"} className="btn-primary mt-4">
              Ver radiografía
            </Link>
          </>
        )}
        {state === "error" && (
          <>
            <h1 className="font-display text-xl font-semibold text-red-600">No se pudo completar</h1>
            <p className="mt-2 text-sm text-muted">{message}</p>
            <Link href="/app/conectar" className="btn-ghost mt-4">Intentar de nuevo</Link>
          </>
        )}
      </div>
    </div>
  );
}

export default function ConnectReturn() {
  return (
    <Suspense fallback={<p className="text-sm text-muted">Cargando…</p>}>
      <ReturnInner />
    </Suspense>
  );
}
