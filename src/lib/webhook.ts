import crypto from "node:crypto";

export const WEBHOOK_SECRET_PARAM = "cx_secret";

export function generateWebhookSecret() {
  return `cx_whsec_${crypto.randomBytes(24).toString("base64url")}`;
}

export function stripWebhookSecret(url?: string | null) {
  if (!url) return null;
  try {
    const u = new URL(url);
    u.searchParams.delete(WEBHOOK_SECRET_PARAM);
    return u.toString();
  } catch {
    return url;
  }
}

export function withWebhookSecret(url: string, secret?: string | null) {
  const base = stripWebhookSecret(url) || url;
  if (!secret) return base;
  try {
    const u = new URL(base);
    u.searchParams.set(WEBHOOK_SECRET_PARAM, secret);
    return u.toString();
  } catch {
    return base;
  }
}
