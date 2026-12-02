import { handleError, ok } from "@/lib/api";
import { requireApiKey } from "@/lib/developer";

export const runtime = "nodejs";

export async function GET(req: Request) {
  try {
    const { account, key } = await requireApiKey(req);
    return ok({
      status: "ok",
      version: "v1",
      account: { id: account.id, name: account.name },
      scopes: key.scopes || [],
      time: new Date().toISOString(),
    });
  } catch (e) {
    return handleError(e);
  }
}
