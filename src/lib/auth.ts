import { auth, currentUser } from "@clerk/nextjs/server";
import { and, eq } from "drizzle-orm";
import { getDb } from "./db";
import { accounts, connections } from "./db/schema";

export async function requireAccount() {
  const { userId } = await auth();
  if (!userId) throw new Error("UNAUTHORIZED");
  const db = getDb();
  const existing = await db.select().from(accounts).where(eq(accounts.ownerUserId, userId)).limit(1);
  if (existing[0]) return existing[0];

  const user = await currentUser();
  const email = user?.emailAddresses?.[0]?.emailAddress ?? null;
  const name = [user?.firstName, user?.lastName].filter(Boolean).join(" ") || user?.username || null;
  const [created] = await db.insert(accounts).values({ ownerUserId: userId, email, name }).returning();
  return created;
}

export async function requireConnection(id: string) {
  const account = await requireAccount();
  const db = getDb();
  const [conn] = await db
    .select()
    .from(connections)
    .where(and(eq(connections.id, id), eq(connections.accountId, account.id)))
    .limit(1);
  if (!conn) throw new Error("NOT_FOUND");
  return { account, conn, db };
}
