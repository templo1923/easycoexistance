"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

export default function Conectar() {
  const router = useRouter();
  const [webhookUrl, setWebhookUrl] = useState("");
  const [verifyToken, setVerifyToken] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setLoading(true);
    try {
      const res = await fetch("/api/connect/session", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          webhook_url: webhookUrl.trim() || undefined,
          webhook_verify_token: verifyToken.trim() || undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "No se pudo crear la sesión");
      if (verifyToken.trim()) {
        sessionStorage.setItem(`ec_verify:${data.externalRef}`, verifyToken.trim());
      }
      window.location.href = data.url;
    } catch (e) {
      setError((e as Error).message);
      setLoading(false);
    }
  }

  return (
    <div className="mx-auto max-w-2xl">
      <h1 className="font-display text-2xl font-semibold tracking-tight">Conectar número</h1>
      <p className="mt-1 text-sm text-muted">
        Opcional: define ahora a dónde irán los mensajes. Si lo dejas vacío, podrás aplicarlo después.
      </p>

      <form onSubmit={submit} className="card mt-6 space-y-4 p-6">
        <div>
          <label className="label" htmlFor="webhook">Webhook URL de tu otro panel</label>
          <input
            id="webhook"
            className="input"
            placeholder="https://tu-panel.com/api/whatsapp/webhook/..."
            value={webhookUrl}
            onChange={(e) => setWebhookUrl(e.target.value)}
          />
          <p className="mt-1 text-xs text-muted">Debe ser https:// y máximo 200 caracteres.</p>
        </div>
        <div>
          <label className="label" htmlFor="verify">Verify Token de ese panel</label>
          <input
            id="verify"
            className="input"
            placeholder="El token que tu panel responde al hub.challenge"
            value={verifyToken}
            onChange={(e) => setVerifyToken(e.target.value)}
          />
          <p className="mt-1 text-xs text-muted">Mínimo 8 caracteres. Se guarda cifrado.</p>
        </div>

        {error && <p className="text-sm text-red-600">{error}</p>}

        <button type="submit" disabled={loading} className="btn-primary w-full py-3">
          {loading ? "Creando sesión…" : "Conectar WhatsApp →"}
        </button>
        <p className="text-xs text-muted">
          Se abrirá la página de EasyCoexistence con el registro de Meta. El popup muestra EasyCoexistence;
          no es white-label.
        </p>
      </form>

      <button onClick={() => router.push("/app/conexiones")} className="btn-ghost mt-4">
        Volver a conexiones
      </button>
    </div>
  );
}
