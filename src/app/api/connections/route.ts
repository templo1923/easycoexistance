import { desc, eq } from "drizzle-orm";
import { isAdmin, requireAccount } from "@/lib/auth";
import { handleError, ok } from "@/lib/api";
import { getDb } from "@/lib/db";
import { accounts, connections } from "@/lib/db/schema";
import { publicConnection } from "@/lib/connections";
import { ownedConnectionsFilter } from "@/lib/developer";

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
        data: rows.map((r) => ({
          ...publicConnection(r.conn),
          accountEmail: r.accountEmail,
          accountName: r.accountName,
        })),
        isAdmin: true,
      });
    }

    const rows = await db
      .select()
      .from(connections)
      .where(await ownedConnectionsFilter(account.id))
      .orderBy(desc(connections.createdAt));
    return ok({ data: rows.map(publicConnection), isAdmin: admin });
  } catch (e) {
    return handleError(e);
  }
}
