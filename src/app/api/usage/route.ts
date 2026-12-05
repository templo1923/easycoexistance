import { desc } from "drizzle-orm";
import { requireAccount } from "@/lib/auth";
import { handleError, ok } from "@/lib/api";
import { getDb } from "@/lib/db";
import { connections } from "@/lib/db/schema";
import { easy } from "@/lib/easy";
import { getConversationAnalytics } from "@/lib/meta";
import { emptyUsage, mergeUsage, parseConversationAnalytics, type ParsedUsage } from "@/lib/usage";
import { ownedConnectionsFilter } from "@/lib/developer";

export const runtime = "nodejs";

const LABELS: Record<string, string> = {
  marketing: "Marketing",
  utility: "Utilidad",
  authentication: "AutenticaciÃ³n",
  service: "Servicio",
  other: "Otras",
};

export async function GET(req: Request) {
  try {
    const account = await requireAccount();
    const url = new URL(req.url);
    const days = Math.min(Math.max(Number(url.searchParams.get("days")) || 30, 1), 90);

    const rows = await getDb()
      .select()
      .from(connections)
      .where(await ownedConnectionsFilter(account.id))
      .orderBy(desc(connections.createdAt));

    const endMs = Date.now();
    const startMs = endMs - (days - 1) * 86_400_000;
    const start = Math.floor(startMs / 1000);
    const end = Math.floor(endMs / 1000);

    const results = await Promise.all(
      rows.map(async (conn) => {
        const base = {
          id: conn.id,
          name: conn.displayName || conn.phone || "ConexiÃ³n",
          phone: conn.phone,
          status: conn.status,
          total: 0,
          cost: 0,
          available: false,
          error: null as string | null,
        };

        if (!conn.tokenReady) {
          return { ...base, error: "Token no listo. Reconecta el nÃºmero." };
        }
        if (!conn.wabaId || !conn.phoneNumberId) {
          return { ...base, error: "Faltan datos de Meta (waba_id o phone_number_id)." };
        }

        try {
          const full = await easy.getConnection(conn.easyConnectionId, true);
          const cred = full.credentials;
          if (!cred?.access_token) {
            return { ...base, error: "Easy no entregÃ³ access_token." };
          }

          const payload = await getConversationAnalytics(cred.graph_api_base, cred.access_token, conn.wabaId, {
            start,
            end,
            granularity: "DAILY",
            phoneNumbers: [conn.phoneNumberId],
          });
          const parsed = parseConversationAnalytics(payload);
          return {
            ...base,
            total: parsed.total,
            cost: parsed.cost,
            available: true,
            parsed,
          };
        } catch (e) {
          return { ...base, error: (e as Error).message || "Meta no devolviÃ³ datos de uso." };
        }
      })
    );

    const usage = emptyUsage();
    for (const r of results) {
      if ("parsed" in r && r.parsed) mergeUsage(usage, r.parsed as ParsedUsage);
    }

    const filled = new Map(usage.days.map((d) => [d.date, d]));
    const series: Array<{ date: string; total: number; cost: number }> = [];
    const today = new Date();
    for (let i = days - 1; i >= 0; i -= 1) {
      const d = new Date(today.getTime() - i * 86_400_000).toISOString().slice(0, 10);
      const row = filled.get(d);
      series.push({ date: d, total: row?.total || 0, cost: row?.cost || 0 });
    }

    const categories = Object.entries(usage.categories).map(([key, value]) => ({
      key,
      label: LABELS[key] || key,
      count: value.count,
      cost: value.cost,
      percent: usage.total ? (value.count / usage.total) * 100 : 0,
    }));

    const available = results.filter((r) => r.available).length;

    return ok({
      range: { days, start: new Date(startMs).toISOString(), end: new Date(endMs).toISOString() },
      totals: {
        conversations: usage.total,
        cost: usage.cost,
        connections: results.length,
        available,
        unavailable: results.length - available,
      },
      categories,
      series,
      connections: results.map((r) => ({
        id: r.id,
        name: r.name,
        phone: r.phone,
        status: r.status,
        total: r.total,
        cost: r.cost,
        available: r.available,
        error: r.error,
      })),
    });
  } catch (e) {
    return handleError(e);
  }
}
