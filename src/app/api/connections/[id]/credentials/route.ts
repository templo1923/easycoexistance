import { requireConnection } from "@/lib/auth";
import { fail, handleError, ok } from "@/lib/api";
import { easy } from "@/lib/easy";

export const runtime = "nodejs";

export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params;
    const { conn } = await requireConnection(id, { allowTenant: false });
    if (!conn.tokenReady) return fail("token_ready es false: reconecta el número", 409);
    const full = await easy.getConnection(conn.easyConnectionId, true);
    const cred = full.credentials;
    if (!cred?.access_token) return fail("Easy no entregó access_token", 409);
    return ok({
      phone_number_id: full.phone_number_id,
      waba_id: full.waba_id,
      phone: full.phone,
      access_token: cred.access_token,
      graph_api_base: cred.graph_api_base,
      send_endpoint: cred.send_endpoint,
      webhook_url: full.webhook_url,
    });
  } catch (e) {
    return handleError(e);
  }
}
