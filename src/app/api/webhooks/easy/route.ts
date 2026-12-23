import crypto from "node:crypto";
import { eq } from "drizzle-orm";
import { getDb } from "@/lib/db";
import { connectionEvents, connections, eventsInbox } from "@/lib/db/schema";
import { recomputeAlerts } from "@/lib/connections";

export const runtime = "nodejs";

function verifySignature(raw: string, header: string | null, secret: string | undefined) {
  if (!secret) return false;
  if (!header) return false;
  const parts = Object.fromEntries(
    header.split(",").map((p) => {
      const i = p.indexOf("=");
      return [p.slice(0, i).trim(), p.slice(i + 1).trim()];
    })
  ) as Record<string, string>;
  const t = parts.t;
  const v1 = parts.v1;
  if (!t || !v1) return false;
  if (Math.abs(Date.now() / 1000 - Number(t)) > 300) return false;
  const expected = crypto.createHmac("sha256", secret).update(`${t}.${raw}`).digest("hex");
  const a = Buffer.from(expected);
  const b = Buffer.from(v1);
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

export async function POST(req: Request) {
  const raw = await req.text();
  if (!verifySignature(raw, req.headers.get("x-ec-signature"), process.env.EASY_EVENTS_SECRET)) {
    return new Response("Firma inválida", { status: 401 });
  }

  let body: any = {};
  try {
    body = JSON.parse(raw);
  } catch {
    return new Response("JSON inválido", { status: 400 });
  }

  const db = getDb();
  const deliveryId: string = body.id || req.headers.get("x-ec-delivery") || crypto.randomUUID();
  const event: string = body.event || req.headers.get("x-ec-event") || "unknown";

  const [inserted] = await db
    .insert(eventsInbox)
    .values({ id: deliveryId, event, connectionId: body.connection?.id ?? null, payload: body })
    .onConflictDoNothing()
    .returning({ id: eventsInbox.id });
  if (!inserted) {
    // Solo saltamos si ya se procesó; si quedó a medias, dejamos que el reintento lo complete.
    const [existing] = await db
      .select({ processedAt: eventsInbox.processedAt })
      .from(eventsInbox)
      .where(eq(eventsInbox.id, deliveryId))
      .limit(1);
    if (existing?.processedAt) {
      return Response.json({ received: true, duplicate: true });
    }
  }

  const easyConnectionId: string | undefined = body.connection?.id;
  if (easyConnectionId) {
    const [conn] = await db.select().from(connections).where(eq(connections.easyConnectionId, easyConnectionId)).limit(1);
    if (conn) {
      const c = body.connection;
      const [updated] = await db
        .update(connections)
        .set({
          status: c.status ?? conn.status,
          tokenReady: typeof c.token_ready === "boolean" ? c.token_ready : conn.tokenReady,
          sendingHealth: c.sending_health ?? conn.sendingHealth,
          qualityRating: c.quality_rating ?? conn.qualityRating,
          lastActivityAt: new Date(),
          updatedAt: new Date(),
        })
        .where(eq(connections.id, conn.id))
        .returning();

      await db
        .insert(connectionEvents)
        .values({
          connectionId: conn.id,
          source: "easy",
          type: event,
          summary: body.reason ? `${event} (${body.reason})` : event,
          payload: body,
          externalEventId: `easy:${deliveryId}`,
          occurredAt: body.occurred_at ? new Date(body.occurred_at) : new Date(),
        })
        .onConflictDoNothing();

      await recomputeAlerts(updated);
    }
  }

  await db.update(eventsInbox).set({ processedAt: new Date() }).where(eq(eventsInbox.id, deliveryId));
  return Response.json({ received: true });
}
