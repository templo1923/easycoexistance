import { desc, eq } from "drizzle-orm";
import { requireAccount } from "@/lib/auth";
import { fail, handleError, ok } from "@/lib/api";
import { getDb } from "@/lib/db";
import { onboardingLinks, tenants } from "@/lib/db/schema";
import {
  createOnboardingLink,
  normalizeProvider,
  onboardingUrl,
  publicOnboardingLink,
  requireTenant,
} from "@/lib/developer";
import { isValidWebhookUrl, MAX_WEBHOOK_URL_LENGTH, MIN_VERIFY_TOKEN_LENGTH } from "@/lib/webhook";

export const runtime = "nodejs";

function baseUrl(req: Request) {
  return (process.env.APP_URL || new URL(req.url).origin).replace(/\/$/, "");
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
    if (webhookUrl && !isValidWebhookUrl(webhookUrl)) {
      return fail("El webhook debe ser una URL HTTPS pública y válida");
    }
    if (webhookUrl.length > MAX_WEBHOOK_URL_LENGTH) {
      return fail(`La URL del webhook no puede superar ${MAX_WEBHOOK_URL_LENGTH} caracteres`);
    }
    const verifyToken = String(body.webhookVerifyToken || "").trim();
    if (verifyToken && !webhookUrl) {
      return fail("Indica la URL del webhook si defines un verify token");
    }
    if (webhookUrl && verifyToken.length < MIN_VERIFY_TOKEN_LENGTH) {
      return fail(`El verify token debe tener al menos ${MIN_VERIFY_TOKEN_LENGTH} caracteres`);
    }

    const provider = normalizeProvider(body.provider);
    if (!provider) return fail("provider debe ser easy u openbsp");

    await requireTenant(account.id, tenantId);
    const created = await createOnboardingLink({
      accountId: account.id,
      tenantId,
      provider,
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
