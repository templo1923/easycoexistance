import { requireConnection } from "@/lib/auth";
import { handleError, ok } from "@/lib/api";
import { publicConnection, syncConnection, syncTimeline } from "@/lib/connections";

export const runtime = "nodejs";

export async function POST(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params;
    const { conn } = await requireConnection(id);
    const updated = await syncConnection(conn);
    await syncTimeline(updated).catch(() => undefined);
    return ok({ connection: publicConnection(updated) });
  } catch (e) {
    return handleError(e);
  }
}
