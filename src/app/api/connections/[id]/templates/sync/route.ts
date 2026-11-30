import { requireConnection } from "@/lib/auth";
import { handleError, ok } from "@/lib/api";
import { getCredentials } from "@/lib/creds";
import { syncTemplates } from "@/lib/templates";

export const runtime = "nodejs";

export async function POST(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params;
    const { conn } = await requireConnection(id);
    const cred = await getCredentials(conn);
    const count = await syncTemplates(conn, cred.graph_api_base, cred.access_token);
    return ok({ synced: count });
  } catch (e) {
    return handleError(e);
  }
}
