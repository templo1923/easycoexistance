import { requireAccount } from "@/lib/auth";
import { handleError, ok } from "@/lib/api";
import { sendTestDestinationById } from "@/lib/notifications";

export const runtime = "nodejs";

export async function POST(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const account = await requireAccount();
    const { id } = await params;
    const result = await sendTestDestinationById(account.id, id);
    return ok(result);
  } catch (e) {
    return handleError(e);
  }
}
