import { and, eq } from "drizzle-orm";
import { requireAccount } from "@/lib/auth";
import { fail, handleError, ok } from "@/lib/api";
import { getDb } from "@/lib/db";
import { onboardingLinks } from "@/lib/db/schema";

export const runtime = "nodejs";

export async function DELETE(
  _req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const account = await requireAccount();
    const { id } = await params;
    const [row] = await getDb()
      .delete(onboardingLinks)
      .where(and(eq(onboardingLinks.id, id), eq(onboardingLinks.accountId, account.id)))
      .returning({ id: onboardingLinks.id });
    if (!row) return fail("Enlace no encontrado", 404);
    return ok({ deleted: true });
  } catch (e) {
    return handleError(e);
  }
}
