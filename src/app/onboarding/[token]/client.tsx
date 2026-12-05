"use client";

import { useState } from "react";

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
  color,
  cta,
  loadingLabel,
  hint,
  defaultWebhookUrl,
  defaultVerifyToken,
  copy,
}: {
  token: string;
  color: string;
  cta: string;
  loadingLabel: string;
  hint: string;
  defaultWebhookUrl: string;
  defaultVerifyToken: string;
  copy: WebhookCopy;
}) {
  const [url, setUrl] = useState(defaultWebhookUrl);
  const [verifyToken, setVerifyToken] = useState(defaultVerifyToken);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const hasPrefill = Boolean(defaultWebhookUrl || defaultVerifyToken);

  async function start(e: React.FormEvent) {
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

    setLoading(true);
    try {
      const res = await fetch(`/api/onboarding/${token}/session`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ webhook_url: cleanUrl, verify_token: cleanToken }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "No se pudo iniciar la conexión");
      window.location.href = data.url;
    } catch (e) {
      setError((e as Error).message);
      setLoading(false);
    }
  }

  return (
    <form onSubmit={start} className="space-y-3" noValidate>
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

      <button
        type="submit"
        disabled={loading}
        className="btn-primary w-full py-3 disabled:opacity-60"
        style={{ backgroundColor: color }}
      >
        {loading ? loadingLabel : cta}
      </button>
      <p className="text-xs text-muted">{hint}</p>
    </form>
  );
}
