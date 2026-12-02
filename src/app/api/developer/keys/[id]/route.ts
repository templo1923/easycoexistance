import { and, eq, isNull } from "drizzle-orm";
import { requireAccount } from "@/lib/auth";
import { fail, handleError, ok } from "@/lib/api";
import { getDb } from "@/lib/db";
import { apiKeys } from "@/lib/db/schema";

export const runtime = "nodejs";

export async function DELETE(
  _req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const account = await requireAccount();
    const { id } = await params;
    const [row] = await getDb()
      .update(apiKeys)
      .set({ revokedAt: new Date() })
      .where(
        and(
          eq(apiKeys.id, id),
          eq(apiKeys.accountId, account.id),
          isNull(apiKeys.revokedAt)
        )
      )
      .returning({ id: apiKeys.id });
    if (!row) return fail("Clave no encontrada", 404);
    return ok({ revoked: true });
  } catch (e) {
    return handleError(e);
  }
}
