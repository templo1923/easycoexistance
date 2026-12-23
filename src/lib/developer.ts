import crypto from "node:crypto";
import { and, eq, inArray, isNull, or, type SQL } from "drizzle-orm";
import { getDb } from "./db";
import { accounts, apiKeys, connections, onboardingLinks, tenants } from "./db/schema";
import { encrypt } from "./crypto";
import type { ApiScope } from "./developer-scopes";

const KEY_PREFIX = "cx_live_";

export function hashApiKey(key: string) {
  return crypto.createHash("sha256").update(key).digest("hex");
}

export function generateApiKey() {
  const secret = crypto.randomBytes(24).toString("base64url");
  const key = `${KEY_PREFIX}${secret}`;
  return {
    key,
    prefix: key.slice(0, 15),
    keyHash: hashApiKey(key),
  };
}

export function generateOnboardingToken() {
  return crypto.randomBytes(18).toString("base64url");
}

export function hasScope(key: { scopes?: string[] | null }, scope: ApiScope) {
  const scopes = key.scopes || [];
  if (scopes.includes(scope)) return true;
  if (scope.endsWith(":read")) return scopes.includes(scope.replace(":read", ":write"));
  return false;
}

export function requireScope(key: { scopes?: string[] | null }, scope: ApiScope) {
  if (!hasScope(key, scope)) {
    throw Object.assign(new Error("FORBIDDEN"), { status: 403 });
  }
}

export async function requireApiKey(req: Request) {
  const header = req.headers.get("authorization") || "";
  const token = header.toLowerCase().startsWith("bearer ") ? header.slice(7).trim() : "";
  if (!token) throw new Error("UNAUTHORIZED");

  const db = getDb();
  const [row] = await db
    .select({ key: apiKeys, account: accounts })
    .from(apiKeys)
    .innerJoin(accounts, eq(apiKeys.accountId, accounts.id))
    .where(and(eq(apiKeys.keyHash, hashApiKey(token)), isNull(apiKeys.revokedAt)))
    .limit(1);

  if (!row) throw new Error("UNAUTHORIZED");

  void db
    .update(apiKeys)
    .set({ lastUsedAt: new Date() })
    .where(eq(apiKeys.id, row.key.id))
    .catch(() => {});

  return row;
}

export async function findOnboardingLink(token: string) {
  const [row] = await getDb()
    .select({
      link: onboardingLinks,
      tenant: tenants,
      accountName: accounts.name,
    })
    .from(onboardingLinks)
    .innerJoin(tenants, eq(onboardingLinks.tenantId, tenants.id))
    .innerJoin(accounts, eq(onboardingLinks.accountId, accounts.id))
    .where(eq(onboardingLinks.token, token))
    .limit(1);
  return row || null;
}

export function linkIsExpired(link: { expiresAt: Date }) {
  return link.expiresAt.getTime() < Date.now();
}

export async function requireTenant(accountId: string, tenantId: string) {
  const [tenant] = await getDb()
    .select()
    .from(tenants)
    .where(and(eq(tenants.id, tenantId), eq(tenants.accountId, accountId)))
    .limit(1);
  if (!tenant) throw new Error("NOT_FOUND");
  return tenant;
}

export async function ownedConnectionsFilter(accountId: string): Promise<SQL> {
  const owned = await getDb()
    .select({ id: tenants.id })
    .from(tenants)
    .where(eq(tenants.accountId, accountId));
  if (!owned.length) return eq(connections.accountId, accountId);
  return or(eq(connections.accountId, accountId), inArray(connections.tenantId, owned.map((t) => t.id)))!;
}

export async function ownedConnectionIds(accountId: string) {
  const rows = await getDb()
    .select({ id: connections.id })
    .from(connections)
    .where(await ownedConnectionsFilter(accountId));
  return rows.map((r) => r.id);
}

export function normalizeTenantRef(value: string) {
  return value
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9_-]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 48);
}

export async function createOnboardingLink(opts: {
  accountId: string;
  tenantId: string;
  provider?: string | null;
  label?: string | null;
  webhookUrl?: string | null;
  verifyToken?: string | null;
  days?: number;
}) {
  const token = generateOnboardingToken();
  const days = Math.min(Math.max(opts.days ?? 7, 1), 30);
  const expiresAt = new Date(Date.now() + days * 86_400_000);
  const provider = normalizeProvider(opts.provider);
  if (!provider) {
    throw Object.assign(new Error("provider debe ser easy u openbsp"), { status: 400 });
  }

  const [link] = await getDb()
    .insert(onboardingLinks)
    .values({
      accountId: opts.accountId,
      tenantId: opts.tenantId,
      token,
      provider,
      label: opts.label?.trim() || null,
      webhookUrl: opts.webhookUrl?.trim() || null,
      webhookVerifyTokenEnc: opts.verifyToken?.trim() ? encrypt(opts.verifyToken.trim()) : null,
      expiresAt,
    })
    .returning();

  return { link, token };
}

export function normalizeProvider(value: unknown) {
  const provider = String(value ?? "").trim().toLowerCase();
  if (!provider) return "easy";
  return provider === "openbsp" || provider === "easy" ? provider : null;
}

export function onboardingPath(token: string) {
  return `/onboarding/${token}`;
}

export function onboardingUrl(origin: string, token: string) {
  return `${origin.replace(/\/$/, "")}${onboardingPath(token)}`;
}

export function publicOnboardingLink(link: {
  id: string;
  accountId: string;
  tenantId: string;
  provider?: string;
  label: string | null;
  webhookUrl: string | null;
  expiresAt: Date;
  usedAt: Date | null;
  connectionId: string | null;
  createdAt: Date;
}) {
  return {
    id: link.id,
    tenantId: link.tenantId,
    provider: link.provider || "easy",
    label: link.label,
    webhookUrl: link.webhookUrl,
    expiresAt: link.expiresAt,
    usedAt: link.usedAt,
    connectionId: link.connectionId,
    createdAt: link.createdAt,
  };
}

export function publicApiKey(row: {
  id: string;
  name: string;
  prefix: string;
  scopes: string[] | null;
  lastUsedAt: Date | null;
  revokedAt: Date | null;
  createdAt: Date;
}) {
  return {
    id: row.id,
    name: row.name,
    prefix: row.prefix,
    scopes: row.scopes || [],
    lastUsedAt: row.lastUsedAt,
    revokedAt: row.revokedAt,
    createdAt: row.createdAt,
  };
}
