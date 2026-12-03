"use client";

import { useState } from "react";

export function OnboardingConnect({
  token,
  color,
  cta,
  loadingLabel,
  hint,
}: {
  token: string;
  color: string;
  cta: string;
  loadingLabel: string;
  hint: string;
}) {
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
      <button
        onClick={start}
        disabled={loading}
        className="btn-primary w-full py-3"
        style={{ backgroundColor: color }}
      >
        {loading ? loadingLabel : cta}
      </button>
      {error && <p className="mt-3 text-sm text-red-600">{error}</p>}
      <p className="mt-3 text-xs text-muted">{hint}</p>
    </div>
  );
}
