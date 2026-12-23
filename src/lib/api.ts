import { NextResponse } from "next/server";
import { EasyError } from "./easy";
import { OpenBspError } from "./openbsp";

export function ok(data: unknown, status = 200) {
  return NextResponse.json(data, { status });
}

export function fail(message: string, status = 400, extra?: Record<string, unknown>) {
  return NextResponse.json({ error: message, ...extra }, { status });
}

export function handleError(e: unknown) {
  if (e instanceof EasyError || e instanceof OpenBspError) {
    const status = e.status >= 400 && e.status < 600 ? e.status : 502;
    return fail("No se pudo completar la operación de WhatsApp.", status);
  }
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
