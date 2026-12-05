import { auth, currentUser } from "@clerk/nextjs/server";
import { and, eq, or } from "drizzle-orm";
import { getDb } from "./db";
import { accounts, connections, tenants } from "./db/schema";

export function isAdminEmail(email?: string | null) {
  const list = (process.env.ADMIN_EMAILS || "")
    .split(",")
    .map((s) => s.trim().toLowerCase())
    .filter(Boolean);
  return !!email && list.includes(email.toLowerCase());
}

export function isAdmin(account: { email?: string | null }) {
  return isAdminEmail(account.email);
}

export async function requireAccount() {
  const { userId } = await auth();
  if (!userId) throw new Error("UNAUTHORIZED");
  const db = getDb();
  const existing = await db.select().from(accounts).where(eq(accounts.ownerUserId, userId)).limit(1);
  if (existing[0]) return existing[0];

  const user = await currentUser();
  const email = user?.emailAddresses?.[0]?.emailAddress ?? null;
  const name = [user?.firstName, user?.lastName].filter(Boolean).join(" ") || user?.username || null;

  try {
    const [created] = await db.insert(accounts).values({ ownerUserId: userId, email, name }).returning();
    return created;
  } catch {
    const [row] = await db.select().from(accounts).where(eq(accounts.ownerUserId, userId)).limit(1);
    if (row) return row;
    throw new Error("No se pudo crear la cuenta");
  }
}

export async function requireConnection(
  id: string,
  opts: { allowTenant?: boolean } = {}
) {
  const account = await requireAccount();
  const admin = isAdmin(account);
  const db = getDb();

  if (admin) {
    const [conn] = await db.select().from(connections).where(eq(connections.id, id)).limit(1);
    if (!conn) throw new Error("NOT_FOUND");
    return { account, conn, db, isAdmin: true, viaTenant: false };
  }

  const [row] = await db
    .select({ conn: connections })
    .from(connections)
    .leftJoin(tenants, eq(connections.tenantId, tenants.id))
    .where(
      and(
        eq(connections.id, id),
        or(eq(connections.accountId, account.id), eq(tenants.accountId, account.id))
      )
    )
    .limit(1);

  if (!row) throw new Error("NOT_FOUND");
  const viaTenant = row.conn.accountId !== account.id;
  if (viaTenant && opts.allowTenant === false) throw new Error("FORBIDDEN");
  return { account, conn: row.conn, db, isAdmin: false, viaTenant };
}
