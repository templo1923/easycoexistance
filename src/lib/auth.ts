import { auth, currentUser } from "@clerk/nextjs/server";
import { and, eq } from "drizzle-orm";
import { getDb } from "./db";
import { accounts, connections } from "./db/schema";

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

export async function requireConnection(id: string) {
  const account = await requireAccount();
  const admin = isAdmin(account);
  const db = getDb();
  const where = admin
    ? eq(connections.id, id)
    : and(eq(connections.id, id), eq(connections.accountId, account.id));
  const [conn] = await db.select().from(connections).where(where).limit(1);
  if (!conn) throw new Error("NOT_FOUND");
  return { account, conn, db, isAdmin: admin };
}
