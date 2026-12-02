import { eq } from "drizzle-orm";
import { z } from "zod";
import { isAdmin, requireAccount } from "@/lib/auth";
import { fail, handleError, ok } from "@/lib/api";
import { getDb } from "@/lib/db";
import { paymentProviders } from "@/lib/db/schema";
import { decrypt, encrypt } from "@/lib/crypto";

export const runtime = "nodejs";

const patchSchema = z.object({
  name: z.string().trim().min(1).max(80).optional(),
  kind: z.string().trim().min(1).max(40).optional(),
  country: z.string().trim().length(2).optional(),
  currency: z.string().trim().length(3).optional(),
  enabled: z.boolean().optional(),
  testMode: z.boolean().optional(),
  sortOrder: z.number().int().min(0).max(999).optional(),
  publicConfig: z.record(z.string()).optional(),
  secretConfig: z.record(z.string()).optional(),
});

function clean(values?: Record<string, string>) {
  if (!values) return undefined;
  const out: Record<string, string> = {};
  for (const [k, v] of Object.entries(values)) {
    const key = k.trim();
    const val = String(v ?? "").trim();
    if (key && val) out[key] = val;
  }
  return out;
}

function safe(row: typeof paymentProviders.$inferSelect) {
  return {
    id: row.id,
    name: row.name,
    kind: row.kind,
    country: row.country,
    currency: row.currency,
    enabled: row.enabled,
    testMode: row.testMode,
    sortOrder: row.sortOrder,
    publicConfig: row.publicConfig || {},
    hasSecret: !!row.secretEnc,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

export async function PATCH(req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const me = await requireAccount();
    if (!isAdmin(me)) return fail("No autorizado", 403);
    const { id } = await params;
    const body = patchSchema.parse(await req.json());
    const db = getDb();
    const [existing] = await db.select().from(paymentProviders).where(eq(paymentProviders.id, id)).limit(1);
    if (!existing) return fail("Proveedor no encontrado", 404);

    const incoming = clean(body.secretConfig);
    let secretEnc = existing.secretEnc;
    if (incoming && Object.keys(incoming).length) {
      let current: Record<string, string> = {};
      if (existing.secretEnc) {
        try {
          current = JSON.parse(decrypt(existing.secretEnc));
        } catch {
          current = {};
        }
      }
      secretEnc = encrypt(JSON.stringify({ ...current, ...incoming }));
    }
    const [row] = await db
      .update(paymentProviders)
      .set({
        name: body.name ?? existing.name,
        kind: body.kind ?? existing.kind,
        country: body.country ? body.country.toUpperCase() : existing.country,
        currency: body.currency ? body.currency.toUpperCase() : existing.currency,
        enabled: body.enabled ?? existing.enabled,
        testMode: body.testMode ?? existing.testMode,
        sortOrder: body.sortOrder ?? existing.sortOrder,
        publicConfig: clean(body.publicConfig) ?? existing.publicConfig,
        secretEnc,
        updatedAt: new Date(),
      })
      .where(eq(paymentProviders.id, id))
      .returning();
    return ok({ data: safe(row) });
  } catch (e) {
    return handleError(e);
  }
}

export async function DELETE(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const me = await requireAccount();
    if (!isAdmin(me)) return fail("No autorizado", 403);
    const { id } = await params;
    await getDb().delete(paymentProviders).where(eq(paymentProviders.id, id));
    return ok({ removed: true });
  } catch (e) {
    return handleError(e);
  }
}
