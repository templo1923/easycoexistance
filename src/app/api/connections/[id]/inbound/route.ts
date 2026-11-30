import { requireConnection } from "@/lib/auth";
import { handleError, ok } from "@/lib/api";
import { easy } from "@/lib/easy";

export const runtime = "nodejs";

export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params;
    const { conn } = await requireConnection(id);
    const inbound = await easy.getInbound(conn.easyConnectionId);
    return ok(inbound);
  } catch (e) {
    return handleError(e);
  }
}
