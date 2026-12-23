import crypto from "node:crypto";

export const WEBHOOK_SECRET_PARAM = "cx_secret";
export const MIN_VERIFY_TOKEN_LENGTH = 8;
export const MAX_WEBHOOK_URL_LENGTH = 200;

export function isValidWebhookUrl(value: string) {
  try {
    const url = new URL(value);
    if (url.protocol !== "https:" || !url.hostname || url.username || url.password) return false;
    const host = url.hostname.toLowerCase();
    if (host === "localhost" || host.endsWith(".local")) return false;
    if (host === "0.0.0.0" || host === "::1" || host === "[::1]" || host === "::" || host === "[::]") return false;
    if (/^127\.|^10\.|^192\.168\.|^169\.254\.|^172\.(1[6-9]|2\d|3[01])\./.test(host)) return false;
    return true;
  } catch {
    return false;
  }
}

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
