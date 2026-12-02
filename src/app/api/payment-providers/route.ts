import { and, asc, eq } from "drizzle-orm";
import { handleError, ok } from "@/lib/api";
import { getDb } from "@/lib/db";
import { paymentProviders } from "@/lib/db/schema";

export const runtime = "nodejs";

export async function GET() {
  try {
    const rows = await getDb()
      .select()
      .from(paymentProviders)
      .where(and(eq(paymentProviders.enabled, true)))
      .orderBy(asc(paymentProviders.sortOrder), asc(paymentProviders.name));
    return ok({
      data: rows.map((r) => ({
        id: r.id,
        name: r.name,
        kind: r.kind,
        country: r.country,
        currency: r.currency,
        testMode: r.testMode,
        publicConfig: r.publicConfig || {},
      })),
    });
  } catch (e) {
    return handleError(e);
  }
}
