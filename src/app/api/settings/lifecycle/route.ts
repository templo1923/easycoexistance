import { requireAccount } from "@/lib/auth";
import { handleError, ok } from "@/lib/api";
import { saveLifecycleWebhook, recentDeliveries } from "@/lib/notifications";
import { getAccountSettings, publicSettings } from "@/lib/settings";

export const runtime = "nodejs";

export async function GET() {
  try {
    const account = await requireAccount();
    const row = await getAccountSettings(account.id, account.name);
    const deliveries = await recentDeliveries(account.id);
    return ok({
      settings: publicSettings(row),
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
    const body = await req.json().catch(() => ({}));
    const url = typeof body.url === "string" ? body.url.trim() : null;
    const result = await saveLifecycleWebhook(account.id, url || null);
    return ok({
      settings: publicSettings(result.settings),
      secret: result.secret,
    });
  } catch (e) {
    return handleError(e);
  }
}
