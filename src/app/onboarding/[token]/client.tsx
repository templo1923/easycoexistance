"use client";

import { useState } from "react";

export function OnboardingConnect({ token }: { token: string }) {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  async function start() {
    setError("");
    setLoading(true);
    try {
      const res = await fetch(`/api/onboarding/${token}/session`, { method: "POST" });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "No se pudo iniciar la conexión");
      window.location.href = data.url;
    } catch (e) {
      setError((e as Error).message);
      setLoading(false);
    }
  }

  return (
    <div>
      <button onClick={start} disabled={loading} className="btn-primary w-full py-3">
        {loading ? "Creando sesión…" : "Conectar WhatsApp"}
      </button>
      {error && <p className="mt-3 text-sm text-red-600">{error}</p>}
      <p className="mt-3 text-xs text-muted">
        Se abrirá la ventana oficial de EasyCoexistence con el registro de Meta.
      </p>
    </div>
  );
}
