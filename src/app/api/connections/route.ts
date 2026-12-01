import { desc, eq } from "drizzle-orm";
import { isAdmin, requireAccount } from "@/lib/auth";
import { handleError, ok } from "@/lib/api";
import { getDb } from "@/lib/db";
import { accounts, connections } from "@/lib/db/schema";

export const runtime = "nodejs";

export async function GET(req: Request) {
  try {
    const account = await requireAccount();
    const admin = isAdmin(account);
    const all = admin && new URL(req.url).searchParams.get("scope") === "all";
    const db = getDb();

    if (all) {
      const rows = await db
        .select({ conn: connections, accountEmail: accounts.email, accountName: accounts.name })
        .from(connections)
        .leftJoin(accounts, eq(connections.accountId, accounts.id))
        .orderBy(desc(connections.createdAt));
      return ok({
        data: rows.map((r) => ({ ...r.conn, accountEmail: r.accountEmail, accountName: r.accountName })),
        isAdmin: true,
      });
    }

    const rows = await db
      .select()
      .from(connections)
      .where(eq(connections.accountId, account.id))
      .orderBy(desc(connections.createdAt));
    return ok({ data: rows, isAdmin: admin });
  } catch (e) {
    return handleError(e);
  }
}
