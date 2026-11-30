import { eq } from "drizzle-orm";
import { requireConnection } from "@/lib/auth";
import { fail, handleError, ok } from "@/lib/api";
import { getDb } from "@/lib/db";
import { connections } from "@/lib/db/schema";
import { easy } from "@/lib/easy";
import { encrypt, decrypt } from "@/lib/crypto";

export const runtime = "nodejs";

export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params;
    const { conn } = await requireConnection(id);
    const body = await req.json().catch(() => ({}));
    const url: string = (body.url || "").trim();
    let verifyToken: string = (body.verify_token || "").trim();

    if (!url.startsWith("https://")) return fail("La URL debe ser https://");
    if (url.length > 200) return fail("La URL supera 200 caracteres");
    if (!verifyToken && conn.webhookVerifyTokenEnc) {
      verifyToken = decrypt(conn.webhookVerifyTokenEnc);
    }
    if (!verifyToken || verifyToken.length < 8) return fail("Falta verify_token (mínimo 8)");

    const result = await easy.setWebhook(conn.easyConnectionId, url, verifyToken);
    const [saved] = await getDb()
      .update(connections)
      .set({
        webhookUrl: result.webhook_url || url,
        webhookVerifyTokenEnc: encrypt(verifyToken),
        updatedAt: new Date(),
      })
      .where(eq(connections.id, conn.id))
      .returning();

    return ok({ connection: saved, note: result.note });
  } catch (e) {
    return handleError(e);
  }
}
