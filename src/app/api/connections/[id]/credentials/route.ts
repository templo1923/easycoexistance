import { requireConnection } from "@/lib/auth";
import { handleError, ok } from "@/lib/api";
import { getCredentials } from "@/lib/creds";

export const runtime = "nodejs";

export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params;
    const { conn } = await requireConnection(id, { allowTenant: false });
    const cred = await getCredentials(conn);
    return ok({
      phone_number_id: conn.phoneNumberId,
      waba_id: conn.wabaId,
      phone: conn.phone,
      access_token: cred.access_token,
      graph_api_base: cred.graph_api_base,
      send_endpoint: cred.send_endpoint,
      webhook_url: conn.webhookUrl,
    });
  } catch (e) {
    return handleError(e);
  }
}
