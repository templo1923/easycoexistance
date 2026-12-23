"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";

export default function Conectar() {
  const router = useRouter();
  const [webhookUrl, setWebhookUrl] = useState("");
  const [verifyToken, setVerifyToken] = useState("");
  const [showNotice, setShowNotice] = useState(false);
  const [loading, setLoading] = useState(false);
  const [waitingPopup, setWaitingPopup] = useState(false);
  const [pendingSession, setPendingSession] = useState<string | null>(null);
  const [error, setError] = useState("");

  const popupRef = useRef<Window | null>(null);
  const pendingPayloadRef = useRef<{
    webhook_url: string;
    webhook_verify_token: string;
  } | null>(null);

  useEffect(() => {
    function handleMessage(event: MessageEvent) {
      if (event.origin !== window.location.origin) return;

      if (event.data?.type === "WHATSAPP_CONNECT_RESULT") {
        if (popupRef.current && !popupRef.current.closed) {
          popupRef.current.close();
        }
        popupRef.current = null;
        setWaitingPopup(false);
        setLoading(false);

        if (event.data?.status === "ok") {
          router.push(
            event.data?.connectionId
              ? `/app/conexiones/${event.data.connectionId}`
              : "/app/conexiones"
          );
        } else {
          setError(
            typeof event.data?.message === "string" && event.data.message.trim()
              ? event.data.message
              : "No se pudo completar. La conexión fue cancelada."
          );
        }
        return;
      }

      if (
        event.data?.type === "WHATSAPP_EMBED_DONE" ||
        event.data?.type === "WHATSAPP_EMBED_CLOSED"
      ) {
        if (popupRef.current && !popupRef.current.closed) {
          popupRef.current.close();
        }
        popupRef.current = null;
        setWaitingPopup(false);
        setLoading(false);
        router.push("/app");
      }
    }

    window.addEventListener("message", handleMessage);
    return () => window.removeEventListener("message", handleMessage);
  }, [router]);

  useEffect(() => {
    if (!waitingPopup || pendingSession) return;

    const interval = setInterval(() => {
      if (popupRef.current && popupRef.current.closed) {
        clearInterval(interval);
        popupRef.current = null;
        setWaitingPopup(false);
        setLoading(false);
        router.push("/app");
      }
    }, 500);

    return () => clearInterval(interval);
  }, [waitingPopup, pendingSession, router]);

  useEffect(() => {
    if (!waitingPopup || !pendingSession) return;
    let stopped = false;
    let timer: ReturnType<typeof setInterval> | null = null;

    const finish = (fn: () => void) => {
      if (stopped) return;
      stopped = true;
      if (timer) clearInterval(timer);
      if (popupRef.current && !popupRef.current.closed) popupRef.current.close();
      popupRef.current = null;
      setWaitingPopup(false);
      setLoading(false);
      setPendingSession(null);
      fn();
    };

    async function poll() {
      if (stopped) return;
      const closed = !popupRef.current || popupRef.current.closed;
      try {
        const res = await fetch(
          `/api/connect/finalize?session=${encodeURIComponent(pendingSession!)}&completion=poll`,
          { cache: "no-store" }
        );
        const data = await res.json();
        if (stopped) return;
        if (!res.ok) {
          if (closed) finish(() => setError(data.error || "No se pudo consultar el estado de la conexión."));
          return;
        }
        if (data.connectionId) {
          const connectionId = data.connectionId;
          finish(() => router.push(`/app/conexiones/${connectionId}`));
          return;
        }
        if (data.expired) {
          finish(() => setError("La sesión expiró. Vuelve a intentar."));
          return;
        }
        if (closed) {
          finish(() => setError("Se cerró la ventana antes de completar la conexión. Puedes intentarlo de nuevo."));
        }
      } catch {
        if (closed) finish(() => setError("No se pudo consultar el estado de la conexión."));
      }
    }

    const initial = setTimeout(poll, 1500);
    timer = setInterval(poll, 2000);
    return () => {
      stopped = true;
      clearTimeout(initial);
      if (timer) clearInterval(timer);
    };
  }, [waitingPopup, pendingSession, router]);

  function openCompactPopup() {
    const width = 480;
    const height = 660;
    const left = Math.max(0, Math.round(window.screen.width / 2 - width / 2));
    const top = Math.max(0, Math.round(window.screen.height / 2 - height / 2));

    return window.open(
      "",
      "MetaWhatsAppConnect",
      `width=${width},height=${height},top=${top},left=${left},toolbar=no,menubar=no,scrollbars=yes,resizable=no,location=no,status=no`
    );
  }

  function handleFormSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError("");

    const cleanUrl = webhookUrl.trim();
    const cleanToken = verifyToken.trim();

    if (!cleanUrl) {
      setError("Falta la URL de tu panel.");
      return;
    }

    try {
      const parsed = new URL(cleanUrl);
      if (
        parsed.protocol !== "https:" ||
        !parsed.hostname ||
        parsed.username ||
        parsed.password
      ) {
        throw new Error();
      }
    } catch {
      setError("La URL debe ser HTTPS, pública y válida.");
      return;
    }

    if (cleanToken.length < 8) {
      setError("El verify token debe tener al menos 8 caracteres.");
      return;
    }

    pendingPayloadRef.current = {
      webhook_url: cleanUrl,
      webhook_verify_token: cleanToken,
    };
    setShowNotice(true);
  }

  async function confirmAndOpenPopup() {
    const payload = pendingPayloadRef.current;
    if (!payload) return;

    setError("");
    setLoading(true);
    const popup = openCompactPopup();
    popupRef.current = popup;

    try {
      const res = await fetch("/api/connect/session", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "No se pudo crear la sesión");

      const savePending = (store: Storage) => {
        store.setItem(`ec_verify:${data.sessionId}`, payload.webhook_verify_token);
        store.setItem(`ec_webhook:${data.sessionId}`, payload.webhook_url);
        if (data.externalRef) {
          store.setItem(`ec_verify:${data.externalRef}`, payload.webhook_verify_token);
          store.setItem(`ec_webhook:${data.externalRef}`, payload.webhook_url);
        }
      };
      savePending(sessionStorage);

      if (popup) {
        try {
          savePending(popup.sessionStorage);
        } catch {
          // si el navegador no permite escribir en la ventana emergente, el finalize usa lo guardado en servidor
        }
        if (data.completion === "poll") {
          setPendingSession(data.sessionId);
        }
        popup.location.href = data.url;
        popup.focus();
        setShowNotice(false);
        setWaitingPopup(true);
      } else if (data.completion === "poll") {
        setError("Permite las ventanas emergentes del navegador para conectar WhatsApp.");
        popupRef.current = null;
        setLoading(false);
        setWaitingPopup(false);
      } else {
        window.location.href = data.url;
      }
    } catch (e) {
      if (popup && !popup.closed) popup.close();
      popupRef.current = null;
      setError((e as Error).message);
      setLoading(false);
      setWaitingPopup(false);
    }
  }

  return (
    <div className="mx-auto max-w-2xl">
      <h1 className="font-display text-2xl font-semibold tracking-tight">Conectar número</h1>
      <p className="mt-1 text-sm text-muted">
        Coexis no recibe ni guarda mensajes. Indica la URL HTTPS de tu panel; sin ella, WhatsApp no
        tendrá dónde entregarlos.
      </p>

      <form onSubmit={handleFormSubmit} className="card mt-6 space-y-4 p-6" noValidate>
        <div className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">
          <p className="font-semibold">Webhook obligatorio</p>
          <p className="mt-1 text-xs leading-relaxed">
            Configurarlo ahora también permite que Meta importe el historial. Si lo dejas para
            después, los mensajes nuevos sí llegarán, pero el historial no.
          </p>
        </div>

        <div>
          <label className="label" htmlFor="webhook">
            URL del webhook de tu panel <span className="text-red-600">*</span>
          </label>
          <input
            id="webhook"
            className="input"
            type="url"
            inputMode="url"
            autoComplete="off"
            spellCheck={false}
            placeholder="https://tu-panel.com/api/whatsapp/webhook/..."
            value={webhookUrl}
            onChange={(e) => setWebhookUrl(e.target.value)}
          />
          <p className="mt-1 text-xs text-muted">Debe ser HTTPS, pública y máximo 200 caracteres.</p>
        </div>

        <div>
          <label className="label" htmlFor="verify">
            Verify token de ese panel <span className="text-red-600">*</span>
          </label>
          <input
            id="verify"
            className="input"
            type="text"
            autoComplete="off"
            spellCheck={false}
            minLength={8}
            placeholder="El token que tu panel responde al hub.challenge"
            value={verifyToken}
            onChange={(e) => setVerifyToken(e.target.value)}
          />
          <p className="mt-1 text-xs text-muted">
            Mínimo 8 caracteres. Debe coincidir con tu endpoint y se guarda cifrado.
          </p>
        </div>

        {error && <p className="text-sm text-red-600">{error}</p>}

        {showNotice && (
          <div className="rounded-xl border border-border bg-surface-2/80 p-4 space-y-3">
            <p className="text-sm font-medium">Antes de abrir la ventana de conexión</p>
            <p className="text-xs leading-relaxed text-muted">
              Completa el registro de WhatsApp en la ventana emergente. Esta pantalla detectará la conexión al terminar.
            </p>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                disabled={loading}
                onClick={confirmAndOpenPopup}
                className="btn-primary px-4 py-2 text-sm disabled:opacity-60"
              >
                {loading ? "Abriendo ventana…" : "Abrir ventana de conexión"}
              </button>
              <button
                type="button"
                disabled={loading}
                onClick={() => setShowNotice(false)}
                className="btn-ghost px-4 py-2 text-sm"
              >
                Cancelar
              </button>
            </div>
          </div>
        )}

        {!showNotice && (
          <button
            type="submit"
            disabled={loading}
            className="btn-primary w-full py-3 disabled:opacity-60"
          >
            {loading ? "Creando sesión…" : "Conectar WhatsApp"}
          </button>
        )}

        {waitingPopup && (
          <p className="text-xs text-muted">
            {pendingSession
              ? "Ventana de conexión abierta. Cuando completes el registro, esta pantalla te llevará a la conexión."
              : "Ventana de conexión abierta. Si cancelas o cierras la ventana, regresarás a la pantalla inicial."}
          </p>
        )}
      </form>

      <button onClick={() => router.push("/app")} className="btn-ghost mt-4">
        Volver al inicio
      </button>
    </div>
  );
}

