"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";

export default function Conectar() {
  const router = useRouter();
  const [webhookUrl, setWebhookUrl] = useState("");
  const [verifyToken, setVerifyToken] = useState("");
  const [loading, setLoading] = useState(false);
  const [waitingPopup, setWaitingPopup] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    function handleMessage(event: MessageEvent) {
      if (event.origin !== window.location.origin) return;
      if (event.data?.type === "WHATSAPP_EMBED_DONE") {
        setWaitingPopup(false);
        setLoading(false);
        router.push("/app/conexiones");
      }
    }

    window.addEventListener("message", handleMessage);
    return () => window.removeEventListener("message", handleMessage);
  }, [router]);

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

  async function submit(e: React.FormEvent) {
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

    setLoading(true);
    const popup = openCompactPopup();

    try {
      const res = await fetch("/api/connect/session", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          webhook_url: cleanUrl,
          webhook_verify_token: cleanToken,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "No se pudo crear la sesión");

      sessionStorage.setItem(`ec_verify:${data.externalRef}`, cleanToken);
      sessionStorage.setItem(`ec_webhook:${data.externalRef}`, cleanUrl);

      if (popup) {
        popup.location.href = data.url;
        popup.focus();
        setWaitingPopup(true);
      } else {
        window.location.href = data.url;
      }
    } catch (e) {
      if (popup && !popup.closed) popup.close();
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

      <form onSubmit={submit} className="card mt-6 space-y-4 p-6" noValidate>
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

        {waitingPopup && (
          <p className="text-xs text-muted">
            Ventana emergente abierta. Completa el proceso en Meta y escanea el QR; al terminar
            volverás a conexiones.
          </p>
        )}

        <button type="submit" disabled={loading} className="btn-primary w-full py-3 disabled:opacity-60">
          {loading ? "Creando sesión…" : "Conectar WhatsApp"}
        </button>

        <p className="text-xs text-muted">
          Se abrirá una ventana emergente con el flujo de registro de Meta a través de
          EasyCoexistence.
        </p>
      </form>

      <button onClick={() => router.push("/app/conexiones")} className="btn-ghost mt-4">
        Volver a conexiones
      </button>
    </div>
  );
}