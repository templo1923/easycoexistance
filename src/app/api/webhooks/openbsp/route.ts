import crypto from "node:crypto";
import { eq } from "drizzle-orm";
import { getDb } from "@/lib/db";
import { eventsInbox } from "@/lib/db/schema";
import {
  sanitizeOpenBspPayload,
  verifyOpenBspSignature,
  type OpenBspAddressRow,
} from "@/lib/openbsp";
import { processOpenBspAddress } from "@/lib/openbsp-connect";

export const runtime = "nodejs";

export async function POST(req: Request) {
  const raw = await req.text();
  const id = req.headers.get("webhook-id");
  const valid = verifyOpenBspSignature(
    raw,
    {
      id,
      timestamp: req.headers.get("webhook-timestamp"),
      signature: req.headers.get("webhook-signature"),
    },
    process.env.OPENBSP_WEBHOOK_SECRET
  );
  if (!valid) return new Response("Firma inválida", { status: 401 });

  let body: any = {};
  try {
    body = JSON.parse(raw);
  } catch {
    return new Response("JSON inválido", { status: 400 });
  }

  const db = getDb();
  const deliveryId: string = String(body.id || id || crypto.randomUUID());
  const entity: string = String(body.entity || "unknown");
  const action: string = String(body.action || "update");

  // Coexis es message-blind: solo procesa eventos de cuentas. Si el webhook de
  // OpenBSP quedó suscripto a otras tablas, se responde 200 sin guardar nada.
  if (entity !== "organizations_addresses") {
    return Response.json({ received: true, ignored: true });
  }

  const inboxId = `openbsp:${deliveryId}`;
  const event = `${entity}.${action}`;
  const safePayload = sanitizeOpenBspPayload(body) as Record<string, unknown>;

  const [inserted] = await db
    .insert(eventsInbox)
    .values({ id: inboxId, event, connectionId: null, payload: safePayload })
    .onConflictDoNothing()
    .returning({ id: eventsInbox.id });
  if (!inserted) {
    const [existing] = await db
      .select({ processedAt: eventsInbox.processedAt })
      .from(eventsInbox)
      .where(eq(eventsInbox.id, inboxId))
      .limit(1);
    if (existing?.processedAt) {
      return Response.json({ received: true, duplicate: true });
    }
  }

  try {
    const data = (body.data || {}) as OpenBspAddressRow;
    const result = await processOpenBspAddress(data, { deliveryId: body.id || id || undefined, action });
    if (!result.ignored) {
      await db
        .update(eventsInbox)
        .set({ connectionId: result.connection.id })
        .where(eq(eventsInbox.id, inboxId));
    }
    await db.update(eventsInbox).set({ processedAt: new Date() }).where(eq(eventsInbox.id, inboxId));
  } catch (e) {
    // Dejamos el evento sin processedAt para que el reintento de OpenBSP lo complete.
    console.error("OpenBSP webhook error:", (e as Error).message);
    return Response.json({ received: true, pending: true }, { status: 500 });
  }

  return Response.json({ received: true });
}
