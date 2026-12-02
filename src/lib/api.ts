import { NextResponse } from "next/server";

export function ok(data: unknown, status = 200) {
  return NextResponse.json(data, { status });
}

export function fail(message: string, status = 400, extra?: Record<string, unknown>) {
  return NextResponse.json({ error: message, ...extra }, { status });
}

export function handleError(e: unknown) {
  const err = e as { message?: string; status?: number; code?: string; detail?: unknown };
  const message = err?.message || "Error inesperado";
  const status =
    message === "UNAUTHORIZED"
      ? 401
      : message === "FORBIDDEN"
        ? 403
        : message === "NOT_FOUND"
          ? 404
          : err?.status && err.status >= 400 && err.status < 600
            ? err.status
            : 500;
  return NextResponse.json({ error: message, code: err?.code, detail: err?.detail }, { status });
}
