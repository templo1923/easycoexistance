import { eq } from "drizzle-orm";
import { requireConnection } from "@/lib/auth";
import { fail, handleError, ok } from "@/lib/api";
import { getDb } from "@/lib/db";
import { connections } from "@/lib/db/schema";
import { easy } from "@/lib/easy";
import { encrypt } from "@/lib/crypto";
import { publicConnection } from "@/lib/connections";
import { isValidWebhookUrl } from "@/lib/webhook";

export const runtime = "nodejs";

export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params;
    const { conn } = await requireConnection(id);
    if (conn.provider === "openbsp") {
      return fail("El modo inbound es solo para conexiones de EasyCoexistence", 409);
    }
    const inbound = await easy.getInbound(conn.easyConnectionId!);
    return ok({ ...inbound, hasSecret: !!conn.inboundForwardSecretEnc });
  } catch (e) {
    return handleError(e);
  }
}

export async function PUT(req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params;
    const { conn } = await requireConnection(id, { allowTenant: false });
    if (conn.provider === "openbsp") {
      return fail("El modo inbound es solo para conexiones de EasyCoexistence", 409);
    }
    const body = await req.json().catch(() => ({}));
    const mode = body.mode === "managed" ? "managed" : body.mode === "direct" ? "direct" : null;
    if (!mode) return fail("mode debe ser direct o managed");

    const forwardUrl: string | null = (body.forward_url || "").trim() || null;
    if (mode === "managed" && forwardUrl && !isValidWebhookUrl(forwardUrl)) {
      return fail("forward_url debe ser HTTPS, pública y válida");
    }

    const result = await easy.setInbound(conn.easyConnectionId!, {
      mode,
      forward_url: mode === "managed" ? forwardUrl : null,
      rotate_secret: !!body.rotate_secret,
    });

    const [saved] = await getDb()
      .update(connections)
      .set({
        inboundMode: mode,
        inboundForwardUrl: mode === "managed" ? result.forward_url ?? forwardUrl : null,
        inboundForwardSecretEnc: result.forward_secret
          ? encrypt(result.forward_secret)
          : mode === "direct"
            ? null
            : conn.inboundForwardSecretEnc,
        updatedAt: new Date(),
      })
      .where(eq(connections.id, conn.id))
      .returning();

    return ok({
      connection: publicConnection(saved),
      mode: result.mode,
      forward_url: result.forward_url,
      secret: result.forward_secret,
      hasSecret: !!saved.inboundForwardSecretEnc,
      secret_note: result.secret_note,
    });
  } catch (e) {
    return handleError(e);
  }
}
