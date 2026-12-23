"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";

type WebhookCopy = {
  title: string;
  notice: string;
  url: string;
  urlPlaceholder: string;
  token: string;
  tokenPlaceholder: string;
  prefilled: string;
  help: string;
  requiredUrl: string;
  invalidUrl: string;
  invalidToken: string;
};

export function OnboardingConnect({
  token,
  provider,
  color,
  cta,
  loadingLabel,
  hint,
  defaultWebhookUrl,
  defaultVerifyToken,
  copy,
}: {
  token: string;
  provider?: "easy" | "openbsp";
  color: string;
  cta: string;
  loadingLabel: string;
  hint: string;
  defaultWebhookUrl: string;
  defaultVerifyToken: string;
  copy: WebhookCopy;
}) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [url, setUrl] = useState(defaultWebhookUrl);
  const [verifyToken, setVerifyToken] = useState(defaultVerifyToken);
  const [showNotice, setShowNotice] = useState(false);
  const [loading, setLoading] = useState(false);
  const [waitingPopup, setWaitingPopup] = useState(false);
  const [openbspSession, setOpenbspSession] = useState<string | null>(null);
  const [error, setError] = useState("");
  const hasPrefill = Boolean(defaultWebhookUrl || defaultVerifyToken);

  const popupRef = useRef<Window | null>(null);
  const pendingPayloadRef = useRef<{
    webhook_url: string;
    verify_token: string;
  } | null>(null);

  useEffect(() => {
    if (typeof window === "undefined") return;
    if (window.opener && !window.opener.closed && window.opener !== window) {
      const statusParam = searchParams.get("status") || "";
      const errorParam = searchParams.get("error") || "";
      const isCancelledOrError =
        statusParam === "cancelled" ||
        statusParam === "error" ||
        Boolean(errorParam);

      const message =
        errorParam ||
        (statusParam === "cancelled"
          ? "La conexión fue cancelada. Puedes intentarlo de nuevo."
          : "Se cerró el flujo de conexión. Puedes intentarlo de nuevo.");

      window.opener.postMessage(
        {
          type: "WHATSAPP_CONNECT_RESULT",
          status: statusParam === "ok" ? "ok" : isCancelledOrError ? "cancelled" : "closed",
          message,
          token,
        },
        window.location.origin
      );

      const timer = setTimeout(() => {
        window.close();
      }, 100);

      return () => clearTimeout(timer);
    }
  }, [searchParams, token]);

  useEffect(() => {
    function handleMessage(event: MessageEvent) {
      if (event.origin !== window.location.origin) return;

      if (
        event.data?.type === "WHATSAPP_CONNECT_RESULT" ||
        event.data?.type === "WHATSAPP_EMBED_DONE" ||
        event.data?.type === "WHATSAPP_EMBED_CLOSED"
      ) {
        if (popupRef.current && !popupRef.current.closed) {
          popupRef.current.close();
        }
        popupRef.current = null;
        setWaitingPopup(false);
        setLoading(false);
        setShowNotice(false);
        window.focus();

        if (event.data?.status === "ok") {
          router.push(
            event.data?.connectionId
              ? `/app/conexiones/${event.data.connectionId}`
              : "/app/conexiones"
          );
        } else if (
          event.data?.status === "cancelled" ||
          event.data?.status === "error" ||
          event.data?.status === "closed"
        ) {
          setError(
            typeof event.data?.message === "string" && event.data.message.trim()
              ? event.data.message
              : "La conexión fue cancelada o no se completó. Puedes intentarlo de nuevo."
          );
        } else {
          router.refresh();
        }
      }
    }

    window.addEventListener("message", handleMessage);
    return () => window.removeEventListener("message", handleMessage);
  }, [router]);

  useEffect(() => {
    if (!waitingPopup || openbspSession) return;

    const interval = setInterval(() => {
      if (popupRef.current && popupRef.current.closed) {
        clearInterval(interval);
        popupRef.current = null;
        setWaitingPopup(false);
        setLoading(false);
        setShowNotice(false);
        window.focus();
      }
    }, 500);

    return () => clearInterval(interval);
  }, [waitingPopup, openbspSession]);

  useEffect(() => {
    if (!waitingPopup || !openbspSession) return;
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
      setShowNotice(false);
      setOpenbspSession(null);
      window.focus();
      fn();
    };

    async function poll() {
      if (stopped) return;
      const closed = !popupRef.current || popupRef.current.closed;
      try {
        const res = await fetch(
          `/api/onboarding/${token}/finalize?session=${encodeURIComponent(openbspSession!)}`,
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
          finish(() => setError("La sesión expiró. Puedes intentarlo de nuevo."));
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
  }, [waitingPopup, openbspSession, router, token]);

  function openCompactPopup() {
    const width = 480;
    const height = 660;
    const left = Math.max(0, Math.round(window.screen.width / 2 - width / 2));
    const top = Math.max(0, Math.round(window.screen.height / 2 - height / 2));

    return window.open(
      "",
      "MetaWhatsAppOnboarding",
      `width=${width},height=${height},top=${top},left=${left},toolbar=no,menubar=no,scrollbars=yes,resizable=no,location=no,status=no`
    );
  }

  function handleFormSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError("");

    const cleanUrl = url.trim();
    const cleanToken = verifyToken.trim();

    if (!cleanUrl) {
      setError(copy.requiredUrl);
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
        throw new Error(copy.invalidUrl);
      }
    } catch {
      setError(copy.invalidUrl);
      return;
    }

    if (cleanToken.length < 8) {
      setError(copy.invalidToken);
      return;
    }

    pendingPayloadRef.current = {
      webhook_url: cleanUrl,
      verify_token: cleanToken,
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
      const res = await fetch(`/api/onboarding/${token}/session`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "No se pudo iniciar la conexión");

      if (data.externalRef) {
        sessionStorage.setItem(`ec_verify:${data.externalRef}`, payload.verify_token);
        sessionStorage.setItem(`ec_webhook:${data.externalRef}`, payload.webhook_url);
      }

      if (popup) {
        if (data.provider === "openbsp") {
          setOpenbspSession(data.sessionId);
        }
        popup.location.href = data.url;
        popup.focus();
        setShowNotice(false);
        setWaitingPopup(true);
      } else if (data.provider === "openbsp" || provider === "openbsp") {
        setError("Permite las ventanas emergentes del navegador para conectar con OpenBSP.");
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
    <form onSubmit={handleFormSubmit} className="space-y-3" noValidate>
      <div className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">
        <p className="font-semibold">{copy.title}</p>
        <p className="mt-1 text-xs leading-relaxed">{copy.notice}</p>
      </div>

      <div>
        <label className="label" htmlFor="onboarding-webhook-url">
          {copy.url} <span className="text-red-600">*</span>
        </label>
        <input
          id="onboarding-webhook-url"
          className="input"
          type="url"
          inputMode="url"
          autoComplete="off"
          spellCheck={false}
          placeholder={copy.urlPlaceholder}
          value={url}
          onChange={(e) => setUrl(e.target.value)}
        />
      </div>

      <div>
        <label className="label" htmlFor="onboarding-webhook-token">
          {copy.token} <span className="text-red-600">*</span>
        </label>
        <input
          id="onboarding-webhook-token"
          className="input"
          type="text"
          autoComplete="off"
          spellCheck={false}
          minLength={8}
          placeholder={copy.tokenPlaceholder}
          value={verifyToken}
          onChange={(e) => setVerifyToken(e.target.value)}
        />
        <p className="mt-1 text-xs text-muted">{copy.help}</p>
        {hasPrefill && <p className="mt-1 text-xs text-muted">{copy.prefilled}</p>}
      </div>

      {error && <p className="text-sm text-red-600">{error}</p>}

      {showNotice && (
        <div className="rounded-xl border border-border bg-surface-2/80 p-3 space-y-2">
          <p className="text-xs font-medium">Antes de abrir la ventana de conexión</p>
          <p className="text-xs leading-relaxed text-muted">
            {provider === "openbsp"
              ? "Se abrirá una ventana emergente de OpenBSP. Mantenla abierta hasta terminar: esta pantalla detectará la conexión automáticamente."
              : "Se abrirá una ventana emergente para completar el registro. Al cerrar o terminar, volverás a esta pantalla."}
          </p>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              disabled={loading}
              onClick={confirmAndOpenPopup}
              className="btn-primary px-4 py-2 text-xs disabled:opacity-60"
              style={{ backgroundColor: color }}
            >
              {loading ? loadingLabel : cta}
            </button>
            <button
              type="button"
              disabled={loading}
              onClick={() => setShowNotice(false)}
              className="btn-ghost px-4 py-2 text-xs"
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
          style={{ backgroundColor: color }}
        >
          {loading ? loadingLabel : cta}
        </button>
      )}

      {waitingPopup && (
        <p className="text-xs text-muted">
          {openbspSession
            ? "Ventana de OpenBSP abierta. Cuando completes el registro, esta pantalla te llevará a la conexión."
            : "Ventana de conexión abierta. Si cancelas o cierras la ventana, volverás aquí."}
        </p>
      )}

      <p className="text-xs text-muted">{hint}</p>
    </form>
  );
}
