import { requireConnection } from "@/lib/auth";
import { fail, handleError, ok } from "@/lib/api";
import { easy } from "@/lib/easy";
import { getHealth } from "@/lib/meta";

export const runtime = "nodejs";

export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params;
    const { conn } = await requireConnection(id);
    if (!conn.tokenReady) return fail("token_ready es false: hay que reconectar para consultar Meta", 409);
    if (!conn.wabaId || !conn.phoneNumberId) return fail("Faltan waba_id o phone_number_id", 409);

    const full = await easy.getConnection(conn.easyConnectionId, true);
    const cred = full.credentials;
    if (!cred?.access_token) return fail("Easy no entregó access_token (token_ready false)", 409);

    const health = await getHealth(cred.graph_api_base, cred.access_token, conn.phoneNumberId, conn.wabaId);
    return ok({ health, graphApiBase: cred.graph_api_base });
  } catch (e) {
    return handleError(e);
  }
}
