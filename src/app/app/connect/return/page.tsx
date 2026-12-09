"use client";

import { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";

function ReturnInner() {
  const params = useSearchParams();
  const [state, setState] = useState<"loading" | "ok" | "error">("loading");
  const [message, setMessage] = useState("");
  const [connectionId, setConnectionId] = useState<string | null>(null);

  function notifyOpenerAndClose(payload: Record<string, unknown>) {
    if (typeof window === "undefined") return false;
    if (window.opener && !window.opener.closed) {
      window.opener.postMessage(
        {
          type: "WHATSAPP_CONNECT_RESULT",
          ...payload,
        },
        window.location.origin
      );
      setTimeout(() => {
        window.close();
      }, 120);
      return true;
    }
    return false;
  }

  useEffect(() => {
    const session = params.get("session") || "";
    const connection_id = params.get("connection_id") || "";
    const external_ref = params.get("external_ref") || "";
    const status = params.get("status") || "";

    if (!session) {
      const msg = "No llegó el parámetro session.";
      setState("error");
      setMessage(msg);
      notifyOpenerAndClose({ status: "error", message: msg, externalRef: external_ref });
      return;
    }

    if (status === "cancelled") {
      const msg = "La conexión fue cancelada.";
      setState("error");
      setMessage(msg);
      notifyOpenerAndClose({ status: "cancelled", message: msg, externalRef: external_ref });
      return;
    }

    const verify = sessionStorage.getItem(`ec_verify:${external_ref}`) || "";
    const webhookUrl = sessionStorage.getItem(`ec_webhook:${external_ref}`) || "";

    if (!verify) {
      const msg =
        "No encontramos el verify token. Vuelve a iniciar la conexión desde el mismo navegador.";
      setState("error");
      setMessage(msg);
      notifyOpenerAndClose({ status: "error", message: msg, externalRef: external_ref });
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
        notifyOpenerAndClose({
          status: "ok",
          connectionId: j.connectionId,
          externalRef: external_ref,
        });
      })
      .catch((e) => {
        const msg = (e as Error).message;
        setState("error");
        setMessage(msg);
        notifyOpenerAndClose({ status: "error", message: msg, externalRef: external_ref });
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
            <Link
              href={connectionId ? `/app/conexiones/${connectionId}` : "/app/conexiones"}
              className="btn-primary mt-4"
            >
              Ver radiografía
            </Link>
          </>
        )}
        {state === "error" && (
          <>
            <h1 className="font-display text-xl font-semibold text-red-600">No se pudo completar</h1>
            <p className="mt-2 text-sm text-muted">{message}</p>
            <Link href="/app/conectar" className="btn-ghost mt-4">
              Intentar de nuevo
            </Link>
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
