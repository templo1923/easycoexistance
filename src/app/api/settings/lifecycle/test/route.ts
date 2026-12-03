import { requireAccount } from "@/lib/auth";
import { handleError, ok } from "@/lib/api";
import { emitTestLifecycle } from "@/lib/notifications";

export const runtime = "nodejs";

export async function POST() {
  try {
    const account = await requireAccount();
    const result = await emitTestLifecycle(account.id);
    return ok(result);
  } catch (e) {
    return handleError(e);
  }
}
