export type UsageCategory = "marketing" | "utility" | "authentication" | "service" | "other";

export type DailyUsage = {
  date: string;
  total: number;
  cost: number;
  marketing: number;
  utility: number;
  authentication: number;
  service: number;
  other: number;
};

export type ParsedUsage = {
  days: DailyUsage[];
  total: number;
  cost: number;
  categories: Record<UsageCategory, { count: number; cost: number }>;
};

function normalizeCategory(value?: string): UsageCategory {
  const raw = (value || "").toLowerCase();
  if (raw.startsWith("market")) return "marketing";
  if (raw.startsWith("util")) return "utility";
  if (raw.startsWith("auth")) return "authentication";
  if (raw.startsWith("serv")) return "service";
  return "other";
}

function number(value: unknown) {
  const n = Number(value);
  return Number.isFinite(n) ? n : 0;
}

export function parseConversationAnalytics(payload: any): ParsedUsage {
  const buckets: any[] =
    payload?.conversation_analytics?.data ||
    payload?.data ||
    (Array.isArray(payload?.conversation_analytics) ? payload.conversation_analytics : []);

  const byDate = new Map<string, DailyUsage>();
  const categories: ParsedUsage["categories"] = {
    marketing: { count: 0, cost: 0 },
    utility: { count: 0, cost: 0 },
    authentication: { count: 0, cost: 0 },
    service: { count: 0, cost: 0 },
    other: { count: 0, cost: 0 },
  };

  function getDay(date: string) {
    let day = byDate.get(date);
    if (!day) {
      day = {
        date,
        total: 0,
        cost: 0,
        marketing: 0,
        utility: 0,
        authentication: 0,
        service: 0,
        other: 0,
      };
      byDate.set(date, day);
    }
    return day;
  }

  function addPoint(date: string, category: string | undefined, count: number, cost: number) {
    if (!count && !cost) return;
    const day = getDay(date);
    const key = normalizeCategory(category);
    day.total += count;
    day.cost += cost;
    day[key] += count;
    categories[key].count += count;
    categories[key].cost += cost;
  }

  for (const bucket of buckets) {
    const points: any[] = Array.isArray(bucket?.data_points) ? bucket.data_points : [];
    if (points.length) {
      for (const point of points) {
        const start = number(point?.start);
        const date = start
          ? new Date(start * 1000).toISOString().slice(0, 10)
          : new Date().toISOString().slice(0, 10);
        addPoint(
          date,
          point?.conversation_category,
          number(point?.conversation ?? point?.conversation_count),
          number(point?.cost)
        );
      }
      continue;
    }

    const start = number(bucket?.start);
    const date = start
      ? new Date(start * 1000).toISOString().slice(0, 10)
      : new Date().toISOString().slice(0, 10);
    const cats = bucket?.conversation_analytics?.conversation_categories || [];

    for (const cat of cats) {
      for (const type of cat?.conversation_types || []) {
        for (const dim of type?.conversation_dimensions || []) {
          addPoint(
            date,
            cat?.conversation_category,
            number(dim?.conversation?.conversation_count ?? dim?.conversation_count),
            number(dim?.conversation?.cost ?? dim?.cost)
          );
        }
      }
    }
  }

  const days = [...byDate.values()].sort((a, b) => a.date.localeCompare(b.date));
  const total = days.reduce((sum, d) => sum + d.total, 0);
  const cost = days.reduce((sum, d) => sum + d.cost, 0);

  return { days, total, cost, categories };
}

export function emptyUsage(): ParsedUsage {
  return {
    days: [],
    total: 0,
    cost: 0,
    categories: {
      marketing: { count: 0, cost: 0 },
      utility: { count: 0, cost: 0 },
      authentication: { count: 0, cost: 0 },
      service: { count: 0, cost: 0 },
      other: { count: 0, cost: 0 },
    },
  };
}

export function mergeUsage(target: ParsedUsage, source: ParsedUsage) {
  const map = new Map(target.days.map((d) => [d.date, { ...d }]));

  for (const day of source.days) {
    const existing = map.get(day.date);
    if (!existing) {
      map.set(day.date, { ...day });
      continue;
    }
    for (const key of [
      "total",
      "cost",
      "marketing",
      "utility",
      "authentication",
      "service",
      "other",
    ] as const) {
      existing[key] += day[key];
    }
  }

  for (const key of Object.keys(target.categories) as UsageCategory[]) {
    target.categories[key].count += source.categories[key].count;
    target.categories[key].cost += source.categories[key].cost;
  }

  target.days = [...map.values()].sort((a, b) => a.date.localeCompare(b.date));
  target.total += source.total;
  target.cost += source.cost;
  return target;
}
