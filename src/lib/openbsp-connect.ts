import crypto from "node:crypto";
import { and, desc, eq } from "drizzle-orm";
import { getDb } from "./db";
import {
  connectionEvents,
  connections,
  onboardingLinks,
  openbspSessions,
  type Connection,
} from "./db/schema";
import { encrypt } from "./crypto";
import { recomputeAlerts } from "./connections";
import { emitConnectionLifecycle } from "./notifications";
import {
  openBspIssueReason,
  openBspToFields,
  openbsp,
  openBspOnboardUrl,
  sanitizeOpenBspPayload,
  type OpenBspAddressRow,
} from "./openbsp";
import { stripWebhookSecret } from "./webhook";

function hashVerifyToken(token: string) {
  return crypto.createHash("sha256").update(token).digest("hex");
}

export async function startOpenBspConnect(opts: {
  accountId: string;
  tenantId?: string | null;
  onboardingLinkId?: string | null;
  connectionId?: string | null;
  externalRef: string;
  service?: string;
  name: string;
  webhookUrl: string;
  verifyToken: string;
  expiresAt?: Date;
}) {
  const service = opts.service || "whatsapp";
  const expiresAt = opts.expiresAt ?? new Date(Date.now() + 60 * 60 * 1000);
  const cleanWebhookUrl = stripWebhookSecret(opts.webhookUrl);

  const token = await openbsp.createOnboardingToken({
    name: opts.name,
    service,
    expiresAt,
    callbackUrl: opts.webhookUrl,
    verifyToken: opts.verifyToken,
  });

  const [session] = await getDb()
    .insert(openbspSessions)
    .values({
      accountId: opts.accountId,
      tenantId: opts.tenantId ?? null,
      onboardingLinkId: opts.onboardingLinkId ?? null,
      connectionId: opts.connectionId ?? null,
      tokenId: token.id,
      service,
      externalRef: opts.externalRef,
      label: opts.name,
      webhookUrl: cleanWebhookUrl,
      verifyTokenEnc: encrypt(opts.verifyToken),
      verifyTokenHash: hashVerifyToken(opts.verifyToken),
      expiresAt,
    })
    .returning();

  return { session, url: openBspOnboardUrl(token.id, service) };
}

type OpenBspTarget =
  | { ignored: true; reason: string }
  | {
      ignored: false;
      session: typeof openbspSessions.$inferSelect | null;
      existing: Connection | null;
      address: string;
      service: string;
    };

async function resolveOpenBspTarget(data: OpenBspAddressRow): Promise<OpenBspTarget> {
  const configuredOrg = (process.env.OPENBSP_ORG_ID || "").trim();
  if (configuredOrg && data.organization_id && data.organization_id !== configuredOrg) {
    return { ignored: true, reason: "organization" };
  }

  const address = typeof data.address === "string" && data.address.trim() ? data.address.trim() : null;
  if (!address) return { ignored: true, reason: "address" };
  const service = typeof data.service === "string" && data.service.trim() ? data.service.trim() : "whatsapp";
  const extra =
    data.extra && typeof data.extra === "object" ? (data.extra as Record<string, unknown>) : {};
  const tokenId = typeof extra.onboarding_token_id === "string" ? extra.onboarding_token_id : null;
  const payloadVerifyToken = typeof extra.verify_token === "string" ? extra.verify_token : null;
  const callbackUrl =
    typeof extra.callback_url === "string" ? stripWebhookSecret(extra.callback_url) : null;

  const db = getDb();
  let session: typeof openbspSessions.$inferSelect | null = null;

  if (tokenId) {
    const [found] = await db
      .select()
      .from(openbspSessions)
      .where(eq(openbspSessions.tokenId, tokenId))
      .limit(1);
    session = found || null;
  }

  if (!session && payloadVerifyToken) {
    const hash = hashVerifyToken(payloadVerifyToken);
    const candidates = await db
      .select()
      .from(openbspSessions)
      .where(eq(openbspSessions.verifyTokenHash, hash))
      .orderBy(desc(openbspSessions.createdAt))
      .limit(10);
    const sameService = candidates.filter((candidate) => candidate.service === service);
    session =
      sameService.find((candidate) => {
        if (!callbackUrl) return true;
        const sessionUrl = stripWebhookSecret(candidate.webhookUrl);
        return !sessionUrl || sessionUrl === callbackUrl;
      }) ||
      sameService[0] ||
      null;
  }

  let existing: Connection | null = null;
  const [byAddress] = await db
    .select()
    .from(connections)
    .where(
      and(
        eq(connections.provider, "openbsp"),
        eq(connections.openbspService, service),
        eq(connections.openbspAddress, address)
      )
    )
    .limit(1);
  existing = byAddress || null;

  if (!existing && session) {
    if (session.connectionId) {
      const [bySession] = await db
        .select()
        .from(connections)
        .where(eq(connections.id, session.connectionId))
        .limit(1);
      existing = bySession || null;
    }
    if (!existing) {
      const [byRef] = await db
        .select()
        .from(connections)
        .where(
          and(
            eq(connections.provider, "openbsp"),
            eq(connections.accountId, session.accountId),
            eq(connections.externalRef, session.externalRef)
          )
        )
        .limit(1);
      existing = byRef || null;
    }
  }

  if (session && existing && existing.accountId !== session.accountId) {
    return { ignored: true, reason: "conflict" };
  }

  return { ignored: false, session, existing, address, service };
}

export async function processOpenBspAddress(
  data: OpenBspAddressRow,
  opts: { deliveryId?: string; action?: string } = {}
) {
  const target = await resolveOpenBspTarget(data);
  if (target.ignored) return { ignored: true as const, reason: target.reason };

  const { session, existing, address, service } = target;
  if (!existing && (!session || session.claimedAt)) {
    return { ignored: true as const, reason: "unknown" };
  }

  const db = getDb();
  const fields = openBspToFields({ ...data, address, service });
  const webhookUrl =
    fields.webhookUrl ||
    stripWebhookSecret(session?.webhookUrl) ||
    stripWebhookSecret(existing?.webhookUrl) ||
    existing?.webhookUrl ||
    null;
  const verifyTokenEnc = session?.verifyTokenEnc ?? existing?.webhookVerifyTokenEnc ?? null;
  const now = new Date();
  const createdAt = data.created_at ? new Date(data.created_at) : now;

  let saved: Connection;
  let created = false;

  if (existing) {
    const [updated] = await db
      .update(connections)
      .set({
        ...fields,
        ...(webhookUrl ? { webhookUrl } : {}),
        ...(verifyTokenEnc ? { webhookVerifyTokenEnc: verifyTokenEnc } : {}),
        ...(session?.tenantId && !existing.tenantId ? { tenantId: session.tenantId } : {}),
        connectedAt:
          fields.status === "connected" && !existing.connectedAt
            ? Number.isNaN(createdAt.getTime())
              ? now
              : createdAt
            : existing.connectedAt,
        lastSyncedAt: now,
        updatedAt: now,
      })
      .where(eq(connections.id, existing.id))
      .returning();
    saved = updated;
  } else {
    try {
      const [inserted] = await db
        .insert(connections)
        .values({
          accountId: session!.accountId,
          tenantId: session!.tenantId ?? null,
          externalRef: session!.externalRef,
          ...fields,
          webhookUrl,
          webhookVerifyTokenEnc: verifyTokenEnc,
          connectedAt:
            fields.status === "connected"
              ? Number.isNaN(createdAt.getTime())
                ? now
                : createdAt
              : null,
          lastSyncedAt: now,
          updatedAt: now,
        })
        .returning();
      saved = inserted;
      created = true;
    } catch (e) {
      // Otro webhook/polling pudo insertar la misma dirección en paralelo.
      const [raced] = await db
        .select()
        .from(connections)
        .where(
          and(
            eq(connections.provider, "openbsp"),
            eq(connections.openbspService, service),
            eq(connections.openbspAddress, address)
          )
        )
        .limit(1);
      if (!raced) throw e;
      const [updated] = await db
        .update(connections)
        .set({
          ...fields,
          ...(webhookUrl ? { webhookUrl } : {}),
          ...(verifyTokenEnc ? { webhookVerifyTokenEnc: verifyTokenEnc } : {}),
          ...(session?.tenantId && !raced.tenantId ? { tenantId: session.tenantId } : {}),
          connectedAt:
            fields.status === "connected" && !raced.connectedAt
              ? Number.isNaN(createdAt.getTime())
                ? now
                : createdAt
              : raced.connectedAt,
          lastSyncedAt: now,
          updatedAt: now,
        })
        .where(eq(connections.id, raced.id))
        .returning();
      saved = updated;
    }
  }

  if (session) {
    await db
      .update(openbspSessions)
      .set({
        claimedAt: session.claimedAt ?? now,
        connectionId: saved.id,
        address,
      })
      .where(eq(openbspSessions.id, session.id));

    if (session.onboardingLinkId) {
      await db
        .update(onboardingLinks)
        .set({ usedAt: now, connectionId: saved.id })
        .where(eq(onboardingLinks.id, session.onboardingLinkId));
    }
  }

  if (opts.deliveryId) {
    const reason = openBspIssueReason(data.issue);
    const action = opts.action || "update";
    await db
      .insert(connectionEvents)
      .values({
        connectionId: saved.id,
        source: "openbsp",
        type: `openbsp.account.${action}`,
        summary: `Cuenta ${fields.status}${reason ? ` (${reason})` : ""}`,
        payload: sanitizeOpenBspPayload(data) as Record<string, unknown>,
        externalEventId: `openbsp:${opts.deliveryId}`,
        occurredAt: data.updated_at ? new Date(data.updated_at) : now,
      })
      .onConflictDoNothing();
  }

  await recomputeAlerts(saved);

  if (created || (existing && existing.status !== "connected" && saved.status === "connected")) {
    await emitConnectionLifecycle(saved, "connection.connected").catch(() => {});
  }

  return { ignored: false as const, connection: saved, created };
}

export async function getOpenBspConnectStatus(opts: {
  accountId?: string;
  sessionId: string;
  onboardingLinkId?: string | null;
}) {
  const db = getDb();
  const [session] = await db
    .select()
    .from(openbspSessions)
    .where(eq(openbspSessions.id, opts.sessionId))
    .limit(1);
  if (!session) return null;

  if (opts.onboardingLinkId !== undefined) {
    if (!opts.onboardingLinkId || session.onboardingLinkId !== opts.onboardingLinkId) {
      throw Object.assign(new Error("FORBIDDEN"), { status: 403 });
    }
  } else if (opts.accountId && session.accountId !== opts.accountId) {
    throw Object.assign(new Error("FORBIDDEN"), { status: 403 });
  }

  if (session.claimedAt && session.connectionId) {
    const [conn] = await db
      .select()
      .from(connections)
      .where(eq(connections.id, session.connectionId))
      .limit(1);
    if (conn) {
      return { pending: false, expired: false, connection: conn, connectionId: conn.id };
    }
  }

  try {
    const row = await openbsp.findAddressByOnboardingToken(session.tokenId, session.service);
    if (row) {
      const result = await processOpenBspAddress(row, {});
      if (!result.ignored && result.connection) {
        return {
          pending: false,
          expired: false,
          connection: result.connection,
          connectionId: result.connection.id,
        };
      }
    }
  } catch {
    // El webhook sigue siendo la vía principal; si OpenBSP falla, reintentamos en el siguiente sondeo.
  }

  const expired = Date.now() > session.expiresAt.getTime();
  return {
    pending: !expired,
    expired,
    connection: null as Connection | null,
    connectionId: null as string | null,
  };
}

export function openBspSessionIdFrom(value: unknown) {
  return typeof value === "string" && value.trim() ? value.trim() : null;
}
