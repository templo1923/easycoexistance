import { desc, eq } from "drizzle-orm";
import { requireAccount } from "@/lib/auth";
import { fail, handleError, ok } from "@/lib/api";
import { getDb } from "@/lib/db";
import { onboardingLinks, tenants } from "@/lib/db/schema";
import {
  createOnboardingLink,
  onboardingUrl,
  publicOnboardingLink,
  requireTenant,
} from "@/lib/developer";

export const runtime = "nodejs";

function baseUrl(req: Request) {
  return (process.env.APP_URL || new URL(req.url).origin).replace(/\/$/, "");
}

function validWebhook(value: string) {
  try {
    return new URL(value).protocol === "https:";
  } catch {
    return false;
  }
}

export async function GET(req: Request) {
  try {
    const account = await requireAccount();
    const rows = await getDb()
      .select({ link: onboardingLinks, tenantName: tenants.name, tenantRef: tenants.externalRef })
      .from(onboardingLinks)
      .innerJoin(tenants, eq(onboardingLinks.tenantId, tenants.id))
      .where(eq(onboardingLinks.accountId, account.id))
      .orderBy(desc(onboardingLinks.createdAt));

    return ok({
      data: rows.map(({ link, tenantName, tenantRef }) => ({
        ...publicOnboardingLink(link),
        tenantName,
        tenantRef,
        url: onboardingUrl(baseUrl(req), link.token),
      })),
    });
  } catch (e) {
    return handleError(e);
  }
}

export async function POST(req: Request) {
  try {
    const account = await requireAccount();
    const body = await req.json().catch(() => ({}));
    const tenantId = String(body.tenantId || "").trim();
    if (!tenantId) return fail("Selecciona un cliente");

    const webhookUrl = String(body.webhookUrl || "").trim();
    if (webhookUrl && !validWebhook(webhookUrl)) {
      return fail("El webhook debe ser una URL HTTPS");
    }
    const verifyToken = String(body.webhookVerifyToken || "").trim();
    if (webhookUrl && verifyToken.length < 8) {
      return fail("El verify token debe tener al menos 8 caracteres");
    }

    await requireTenant(account.id, tenantId);
    const created = await createOnboardingLink({
      accountId: account.id,
      tenantId,
      label: body.label ? String(body.label) : null,
      webhookUrl: webhookUrl || null,
      verifyToken: verifyToken || null,
      days: Number(body.days) || 7,
    });

    return ok(
      {
        data: {
          ...publicOnboardingLink(created.link),
          url: onboardingUrl(baseUrl(req), created.token),
        },
      },
      201
    );
  } catch (e) {
    return handleError(e);
  }
}
