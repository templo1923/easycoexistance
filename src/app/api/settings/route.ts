import { desc, eq } from "drizzle-orm";
import { requireAccount } from "@/lib/auth";
import { fail, handleError, ok } from "@/lib/api";
import { getDb } from "@/lib/db";
import { alertDestinations, type AccountSettings } from "@/lib/db/schema";
import { publicAlertDestination, recentDeliveries } from "@/lib/notifications";
import {
  getAccountSettings,
  isSafeHttpsUrl,
  publicSettings,
  updateAccountSettings,
  validBrandColor,
} from "@/lib/settings";

export const runtime = "nodejs";

function clean(value: unknown, max = 200) {
  return String(value || "").trim().slice(0, max);
}

export async function GET() {
  try {
    const account = await requireAccount();
    const row = await getAccountSettings(account.id, account.name);
    const destinations = await getDb()
      .select()
      .from(alertDestinations)
      .where(eq(alertDestinations.accountId, account.id))
      .orderBy(desc(alertDestinations.createdAt));
    const deliveries = await recentDeliveries(account.id);

    return ok({
      account: { id: account.id, name: account.name, email: account.email },
      settings: publicSettings(row),
      destinations: destinations.map(publicAlertDestination),
      deliveries: deliveries.map((d) => ({
        id: d.id,
        event: d.event,
        status: d.status,
        responseStatus: d.responseStatus,
        error: d.error,
        createdAt: d.createdAt,
        deliveredAt: d.deliveredAt,
      })),
    });
  } catch (e) {
    return handleError(e);
  }
}

export async function PUT(req: Request) {
  try {
    const account = await requireAccount();
    await getAccountSettings(account.id, account.name);
    const body = await req.json().catch(() => ({}));
    const patch: Partial<AccountSettings> = {};

    if (body.alertLocale !== undefined) {
      const value = clean(body.alertLocale, 5);
      if (!["es", "en"].includes(value)) return fail("Idioma de alertas inválido");
      patch.alertLocale = value;
    }
    if (body.defaultLocale !== undefined) {
      const value = clean(body.defaultLocale, 5);
      if (!["es", "en"].includes(value)) return fail("Idioma predeterminado inválido");
      patch.defaultLocale = value;
    }
    if (body.brandName !== undefined) patch.brandName = clean(body.brandName, 80) || null;
    if (body.brandColor !== undefined) {
      const value = clean(body.brandColor, 7);
      if (!validBrandColor(value)) return fail("El color debe ser hexadecimal, ej. #097a50");
      patch.brandColor = value;
    }
    if (body.brandLogoUrl !== undefined) {
      const value = clean(body.brandLogoUrl, 500);
      if (value && !isSafeHttpsUrl(value) && !value.startsWith("data:image/")) {
        return fail("El logo debe ser una URL HTTPS");
      }
      patch.brandLogoUrl = value || null;
    }
    if (body.supportEmail !== undefined) {
      const value = clean(body.supportEmail, 160);
      if (value && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)) return fail("Correo inválido");
      patch.supportEmail = value || null;
    }
    if (body.website !== undefined) {
      const value = clean(body.website, 200);
      if (value && !isSafeHttpsUrl(value)) return fail("El sitio debe ser HTTPS");
      patch.website = value || null;
    }
    if (body.intro !== undefined) patch.intro = clean(body.intro, 500) || null;

    const updated = await updateAccountSettings(account.id, patch);
    return ok({ settings: publicSettings(updated) });
  } catch (e) {
    return handleError(e);
  }
}
