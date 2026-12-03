import { and, eq } from "drizzle-orm";
import { requireAccount } from "@/lib/auth";
import { fail, handleError, ok } from "@/lib/api";
import { getDb } from "@/lib/db";
import { alertDestinations } from "@/lib/db/schema";
import { publicAlertDestination } from "@/lib/notifications";

export const runtime = "nodejs";

export async function PATCH(req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const account = await requireAccount();
    const { id } = await params;
    const body = await req.json().catch(() => ({}));
    const active = typeof body.active === "boolean" ? body.active : undefined;
    if (active === undefined) return fail("Falta active");
    const [row] = await getDb()
      .update(alertDestinations)
      .set({ active })
      .where(and(eq(alertDestinations.id, id), eq(alertDestinations.accountId, account.id)))
      .returning();
    if (!row) return fail("Destino no encontrado", 404);
    return ok({ data: publicAlertDestination(row) });
  } catch (e) {
    return handleError(e);
  }
}

export async function DELETE(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const account = await requireAccount();
    const { id } = await params;
    const [row] = await getDb()
      .delete(alertDestinations)
      .where(and(eq(alertDestinations.id, id), eq(alertDestinations.accountId, account.id)))
      .returning({ id: alertDestinations.id });
    if (!row) return fail("Destino no encontrado", 404);
    return ok({ deleted: true });
  } catch (e) {
    return handleError(e);
  }
}
