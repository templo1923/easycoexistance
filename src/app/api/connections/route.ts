import { desc, eq } from "drizzle-orm";
import { requireAccount } from "@/lib/auth";
import { handleError, ok } from "@/lib/api";
import { getDb } from "@/lib/db";
import { connections } from "@/lib/db/schema";

export const runtime = "nodejs";

export async function GET() {
  try {
    const account = await requireAccount();
    const rows = await getDb()
      .select()
      .from(connections)
      .where(eq(connections.accountId, account.id))
      .orderBy(desc(connections.createdAt));
    return ok({ data: rows });
  } catch (e) {
    return handleError(e);
  }
}
