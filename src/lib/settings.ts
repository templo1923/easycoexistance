import { eq } from "drizzle-orm";
import { getDb } from "./db";
import { accountSettings, type AccountSettings } from "./db/schema";

export function publicSettings(row: AccountSettings) {
  return {
    accountId: row.accountId,
    alertLocale: row.alertLocale,
    lifecycleUrl: row.lifecycleUrl,
    hasLifecycleSecret: !!row.lifecycleSecretEnc,
    brandName: row.brandName,
    brandLogoUrl: row.brandLogoUrl,
    brandColor: row.brandColor,
    supportEmail: row.supportEmail,
    website: row.website,
    intro: row.intro,
    defaultLocale: row.defaultLocale,
    updatedAt: row.updatedAt,
  };
}

export async function getAccountSettings(accountId: string, fallbackBrandName?: string | null) {
  const db = getDb();
  const [existing] = await db
    .select()
    .from(accountSettings)
    .where(eq(accountSettings.accountId, accountId))
    .limit(1);
  if (existing) return existing;

  const [created] = await db
    .insert(accountSettings)
    .values({ accountId, brandName: fallbackBrandName || null })
    .onConflictDoNothing()
    .returning();
  if (created) return created;

  const [row] = await db
    .select()
    .from(accountSettings)
    .where(eq(accountSettings.accountId, accountId))
    .limit(1);
  if (!row) throw new Error("No se pudo crear la configuración");
  return row;
}

export async function updateAccountSettings(accountId: string, patch: Partial<AccountSettings>) {
  const db = getDb();
  const [row] = await db
    .update(accountSettings)
    .set({ ...patch, updatedAt: new Date() })
    .where(eq(accountSettings.accountId, accountId))
    .returning();
  if (row) return row;
  const [created] = await db
    .insert(accountSettings)
    .values({ accountId, ...patch })
    .returning();
  return created;
}

export function isSafeHttpsUrl(value: string) {
  try {
    const url = new URL(value);
    if (url.protocol !== "https:") return false;
    const host = url.hostname.toLowerCase();
    if (!host || host === "localhost" || host.endsWith(".local")) return false;
    if (host === "0.0.0.0" || host === "::1" || host === "[::1]") return false;
    if (/^127\./.test(host) || /^10\./.test(host) || /^192\.168\./.test(host)) return false;
    if (/^169\.254\./.test(host)) return false;
    const match = /^172\.(\d{1,3})\./.exec(host);
    if (match && Number(match[1]) >= 16 && Number(match[1]) <= 31) return false;
    return true;
  } catch {
    return false;
  }
}

export function validBrandColor(value: string) {
  return /^#[0-9a-fA-F]{6}$/.test(value);
}
