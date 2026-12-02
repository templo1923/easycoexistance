export const TIER_LABELS: Record<string, string> = {
  TIER_250: "250 / día",
  TIER_1K: "1.000 / día",
  TIER_2K: "2.000 / día",
  TIER_10K: "10.000 / día",
  TIER_100K: "100.000 / día",
  TIER_UNLIMITED: "Ilimitado",
};

export const BLOCK_CODE_LABELS: Record<string, string> = {
  "141006": "Restringido por Meta",
  "131031": "Cuenta bloqueada",
  "131042": "Problema de pago",
  "131048": "Límite por spam",
  "130429": "Límite de velocidad",
  "131056": "Límite de pares",
  "131026": "Mensaje no entregable",
};

export function blockCodeLabel(code?: string | null) {
  if (!code) return "—";
  return BLOCK_CODE_LABELS[code] ? `${BLOCK_CODE_LABELS[code]} (${code})` : code;
}

export const QUALITY_LABELS: Record<string, string> = {
  GREEN: "Verde",
  YELLOW: "Amarillo",
  RED: "Rojo",
  UNKNOWN: "Sin dato",
};

export const STATUS_LABELS: Record<string, string> = {
  connected: "Conectado",
  degraded: "Degradado",
  disconnected: "Desconectado",
  banned: "Baneado",
  suspended: "Suspendido",
  removed: "Eliminado",
  unknown: "Desconocido",
};

export const TEMPLATE_STATUS_LABELS: Record<string, string> = {
  APPROVED: "Aprobada",
  PENDING: "Pendiente",
  REJECTED: "Rechazada",
  PAUSED: "Pausada",
  DISABLED: "Deshabilitada",
  DELETED: "Eliminada",
  IN_APPEAL: "En apelación",
  PENDING_DELETION: "Eliminación pendiente",
  LIMIT_EXCEEDED: "Límite excedido",
};

export function templateStatusLabel(status?: string | null) {
  return (status && TEMPLATE_STATUS_LABELS[status]) || status || "—";
}

export function templateStatusColor(status?: string | null) {
  if (status === "APPROVED") return "border-emerald-200 bg-emerald-50 text-emerald-700";
  if (status === "PENDING" || status === "IN_APPEAL") return "border-amber-200 bg-amber-50 text-amber-700";
  if (status === "REJECTED" || status === "DISABLED") return "border-red-200 bg-red-50 text-red-700";
  if (status === "PAUSED") return "border-orange-200 bg-orange-50 text-orange-700";
  return "border-border bg-surface-2 text-muted";
}

export const SENDING_LABELS: Record<string, string> = {
  AVAILABLE: "Puede iniciar conversaciones",
  LIMITED: "Limitado",
  BLOCKED: "Bloqueado por Meta",
};

export function tierLabel(tier?: string | null) {
  return (tier && TIER_LABELS[tier]) || tier || "Sin dato";
}

export function qualityLabel(q?: string | null) {
  return (q && QUALITY_LABELS[q]) || q || "Sin dato";
}

export function statusLabel(s?: string | null) {
  return (s && STATUS_LABELS[s]) || s || "Sin dato";
}

export function sendingLabel(s?: string | null) {
  return (s && SENDING_LABELS[s]) || s || "Sin dato";
}

export function qualityColor(q?: string | null) {
  if (q === "GREEN") return "text-emerald-700 bg-emerald-50 border-emerald-200";
  if (q === "YELLOW") return "text-amber-700 bg-amber-50 border-amber-200";
  if (q === "RED") return "text-red-700 bg-red-50 border-red-200";
  return "text-muted bg-surface-2 border-border";
}

export function statusColor(s?: string | null) {
  if (s === "connected") return "text-emerald-700 bg-emerald-50 border-emerald-200";
  if (s === "degraded") return "text-amber-700 bg-amber-50 border-amber-200";
  if (s === "disconnected" || s === "banned" || s === "suspended") return "text-red-700 bg-red-50 border-red-200";
  return "text-muted bg-surface-2 border-border";
}

export function formatDate(value?: string | Date | null) {
  if (!value) return "—";
  const d = typeof value === "string" ? new Date(value) : value;
  if (Number.isNaN(d.getTime())) return "—";
  return d.toLocaleString("es-CO", { dateStyle: "medium", timeStyle: "short" });
}

export function relativeTime(value?: string | Date | null) {
  if (!value) return "—";
  const d = typeof value === "string" ? new Date(value) : value;
  if (Number.isNaN(d.getTime())) return "—";
  const seconds = Math.round((d.getTime() - Date.now()) / 1000);
  const abs = Math.abs(seconds);
  const rtf = new Intl.RelativeTimeFormat("es", { numeric: "auto" });
  if (abs < 60) return rtf.format(seconds, "second");
  if (abs < 3600) return rtf.format(Math.round(seconds / 60), "minute");
  if (abs < 86400) return rtf.format(Math.round(seconds / 3600), "hour");
  if (abs < 2592000) return rtf.format(Math.round(seconds / 86400), "day");
  return formatDate(d);
}

export function daysSince(value?: string | Date | null) {
  if (!value) return null;
  const d = typeof value === "string" ? new Date(value) : value;
  if (Number.isNaN(d.getTime())) return null;
  return Math.floor((Date.now() - d.getTime()) / 86_400_000);
}
