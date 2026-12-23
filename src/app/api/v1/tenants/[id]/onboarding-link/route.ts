import { desc, eq } from "drizzle-orm";
import { fail, handleError, ok } from "@/lib/api";
import { getDb } from "@/lib/db";
import { onboardingLinks } from "@/lib/db/schema";
import {
  createOnboardingLink,
  normalizeProvider,
  onboardingUrl,
  requireApiKey,
  requireScope,
  requireTenant,
} from "@/lib/developer";
import { isValidWebhookUrl, MAX_WEBHOOK_URL_LENGTH, MIN_VERIFY_TOKEN_LENGTH } from "@/lib/webhook";

export const runtime = "nodejs";

function baseUrl(req: Request) {
  return (process.env.APP_URL || new URL(req.url).origin).replace(/\/$/, "");
}

function publicLink(link: typeof onboardingLinks.$inferSelect, base: string) {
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
    url: onboardingUrl(base, link.token),
  };
}

export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { account, key } = await requireApiKey(req);
    requireScope(key, "tenants:read");
    const { id } = await params;
    const tenant = await requireTenant(account.id, id);

    const rows = await getDb()
      .select()
      .from(onboardingLinks)
      .where(eq(onboardingLinks.tenantId, tenant.id))
      .orderBy(desc(onboardingLinks.createdAt));

    return ok({ data: rows.map((r) => publicLink(r, baseUrl(req))) });
  } catch (e) {
    return handleError(e);
  }
}

export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { account, key } = await requireApiKey(req);
    requireScope(key, "links:write");
    const { id } = await params;
    const tenant = await requireTenant(account.id, id);

    const body = await req.json().catch(() => ({}));
    const webhookUrl = String(body.webhook_url || body.webhookUrl || "").trim();
    if (webhookUrl && !isValidWebhookUrl(webhookUrl)) {
      return fail("webhook_url debe ser HTTPS, pública y válida");
    }
    if (webhookUrl.length > MAX_WEBHOOK_URL_LENGTH) {
      return fail(`webhook_url no puede superar ${MAX_WEBHOOK_URL_LENGTH} caracteres`);
    }
    const verifyToken = String(body.webhook_verify_token || body.webhookVerifyToken || "").trim();
    if (verifyToken && !webhookUrl) {
      return fail("Indica webhook_url si defines webhook_verify_token");
    }
    if (webhookUrl && verifyToken.length < MIN_VERIFY_TOKEN_LENGTH) {
      return fail(`webhook_verify_token debe tener al menos ${MIN_VERIFY_TOKEN_LENGTH} caracteres`);
    }

    const provider = normalizeProvider(body.provider);
    if (!provider) return fail("provider debe ser easy u openbsp");

    const created = await createOnboardingLink({
      accountId: account.id,
      tenantId: tenant.id,
      provider,
      label: body.label ? String(body.label) : null,
      webhookUrl: webhookUrl || null,
      verifyToken: verifyToken || null,
      days: Number(body.expires_in_days || body.days) || 7,
    });

    return ok({ data: publicLink(created.link, baseUrl(req)) }, 201);
  } catch (e) {
    return handleError(e);
  }
}
