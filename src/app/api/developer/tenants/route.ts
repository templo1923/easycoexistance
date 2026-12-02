import { and, count, desc, eq, inArray } from "drizzle-orm";
import { requireAccount } from "@/lib/auth";
import { fail, handleError, ok } from "@/lib/api";
import { getDb } from "@/lib/db";
import { connections, tenants } from "@/lib/db/schema";
import { normalizeTenantRef } from "@/lib/developer";

export const runtime = "nodejs";

export async function GET() {
  try {
    const account = await requireAccount();
    const rows = await getDb()
      .select()
      .from(tenants)
      .where(eq(tenants.accountId, account.id))
      .orderBy(desc(tenants.createdAt));

    const ids = rows.map((r) => r.id);
    const counts = ids.length
      ? await getDb()
          .select({ tenantId: connections.tenantId, total: count() })
          .from(connections)
          .where(inArray(connections.tenantId, ids))
          .groupBy(connections.tenantId)
      : [];
    const countMap = new Map(counts.map((c) => [c.tenantId, Number(c.total)]));

    return ok({
      data: rows.map((r) => ({ ...r, connectionCount: countMap.get(r.id) || 0 })),
    });
  } catch (e) {
    return handleError(e);
  }
}

export async function POST(req: Request) {
  try {
    const account = await requireAccount();
    const body = await req.json().catch(() => ({}));
    const name = String(body.name || "").trim();
    if (name.length < 2) return fail("El nombre del cliente es obligatorio");
    if (name.length > 80) return fail("El nombre es demasiado largo");

    const externalRef = normalizeTenantRef(String(body.externalRef || name));
    if (externalRef.length < 2) return fail("El identificador no es válido");

    const db = getDb();
    const [duplicate] = await db
      .select({ id: tenants.id })
      .from(tenants)
      .where(and(eq(tenants.accountId, account.id), eq(tenants.externalRef, externalRef)))
      .limit(1);
    if (duplicate) return fail("Ya existe un cliente con ese identificador", 409);

    const [row] = await db
      .insert(tenants)
      .values({ accountId: account.id, name, externalRef })
      .returning();
    return ok({ data: { ...row, connectionCount: 0 } }, 201);
  } catch (e) {
    return handleError(e);
  }
}
