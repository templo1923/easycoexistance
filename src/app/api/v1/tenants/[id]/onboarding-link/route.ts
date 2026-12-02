import { desc, eq } from "drizzle-orm";
import { fail, handleError, ok } from "@/lib/api";
import { getDb } from "@/lib/db";
import { onboardingLinks } from "@/lib/db/schema";
import {
  createOnboardingLink,
  onboardingUrl,
  requireApiKey,
  requireScope,
  requireTenant,
} from "@/lib/developer";

export const runtime = "nodejs";

function baseUrl(req: Request) {
  return (process.env.APP_URL || new URL(req.url).origin).replace(/\/$/, "");
}

function publicLink(link: typeof onboardingLinks.$inferSelect, base: string) {
  return {
    id: link.id,
    tenantId: link.tenantId,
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
    if (webhookUrl) {
      try {
        if (new URL(webhookUrl).protocol !== "https:") throw new Error();
      } catch {
        return fail("webhook_url debe ser HTTPS");
      }
    }
    const verifyToken = String(body.webhook_verify_token || body.webhookVerifyToken || "").trim();
    if (webhookUrl && verifyToken.length < 8) {
      return fail("webhook_verify_token debe tener al menos 8 caracteres");
    }

    const created = await createOnboardingLink({
      accountId: account.id,
      tenantId: tenant.id,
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
