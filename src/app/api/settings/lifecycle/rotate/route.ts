import { requireAccount } from "@/lib/auth";
import { handleError, ok } from "@/lib/api";
import { rotateLifecycleSecret } from "@/lib/notifications";
import { publicSettings } from "@/lib/settings";

export const runtime = "nodejs";

export async function POST() {
  try {
    const account = await requireAccount();
    const result = await rotateLifecycleSecret(account.id);
    return ok({ settings: publicSettings(result.settings), secret: result.secret });
  } catch (e) {
    return handleError(e);
  }
}
