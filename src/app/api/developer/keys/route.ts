import { desc, eq } from "drizzle-orm";
import { requireAccount } from "@/lib/auth";
import { fail, handleError, ok } from "@/lib/api";
import { getDb } from "@/lib/db";
import { apiKeys } from "@/lib/db/schema";
import {
  DEFAULT_API_SCOPES,
  isApiScope,
  type ApiScope,
} from "@/lib/developer-scopes";
import { generateApiKey, publicApiKey } from "@/lib/developer";

export const runtime = "nodejs";

export async function GET() {
  try {
    const account = await requireAccount();
    const rows = await getDb()
      .select()
      .from(apiKeys)
      .where(eq(apiKeys.accountId, account.id))
      .orderBy(desc(apiKeys.createdAt));
    return ok({ data: rows.map(publicApiKey) });
  } catch (e) {
    return handleError(e);
  }
}

export async function POST(req: Request) {
  try {
    const account = await requireAccount();
    const body = await req.json().catch(() => ({}));
    const name = String(body.name || "").trim();
    if (name.length < 2) return fail("Ponle un nombre a la clave");
    if (name.length > 80) return fail("El nombre es demasiado largo");

    const requested: unknown[] = Array.isArray(body.scopes) ? body.scopes : [];
    const scopes = requested.filter(
      (s): s is ApiScope => typeof s === "string" && isApiScope(s)
    );
    const finalScopes = scopes.length ? scopes : DEFAULT_API_SCOPES;

    const generated = generateApiKey();
    const [row] = await getDb()
      .insert(apiKeys)
      .values({
        accountId: account.id,
        name,
        prefix: generated.prefix,
        keyHash: generated.keyHash,
        scopes: finalScopes,
      })
      .returning();

    return ok({ key: generated.key, record: publicApiKey(row) }, 201);
  } catch (e) {
    return handleError(e);
  }
}
