import { asc } from "drizzle-orm";
import { z } from "zod";
import { isAdmin, requireAccount } from "@/lib/auth";
import { fail, handleError, ok } from "@/lib/api";
import { getDb } from "@/lib/db";
import { paymentProviders } from "@/lib/db/schema";
import { encrypt } from "@/lib/crypto";

export const runtime = "nodejs";

const providerSchema = z.object({
  name: z.string().trim().min(1).max(80),
  kind: z.string().trim().min(1).max(40),
  country: z.string().trim().min(2).max(2).default("CO"),
  currency: z.string().trim().min(3).max(3).default("COP"),
  enabled: z.boolean().default(false),
  testMode: z.boolean().default(true),
  sortOrder: z.number().int().min(0).max(999).default(0),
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

export async function GET() {
  try {
    const me = await requireAccount();
    if (!isAdmin(me)) return fail("No autorizado", 403);
    const rows = await getDb().select().from(paymentProviders).orderBy(asc(paymentProviders.sortOrder), asc(paymentProviders.name));
    return ok({ data: rows.map(safe) });
  } catch (e) {
    return handleError(e);
  }
}

export async function POST(req: Request) {
  try {
    const me = await requireAccount();
    if (!isAdmin(me)) return fail("No autorizado", 403);
    const body = providerSchema.parse(await req.json());
    const secret = clean(body.secretConfig) || {};
    const [row] = await getDb()
      .insert(paymentProviders)
      .values({
        name: body.name,
        kind: body.kind,
        country: body.country.toUpperCase(),
        currency: body.currency.toUpperCase(),
        enabled: body.enabled,
        testMode: body.testMode,
        sortOrder: body.sortOrder,
        publicConfig: clean(body.publicConfig) || {},
        secretEnc: Object.keys(secret).length ? encrypt(JSON.stringify(secret)) : null,
      })
      .returning();
    return ok({ data: safe(row) }, 201);
  } catch (e) {
    return handleError(e);
  }
}
