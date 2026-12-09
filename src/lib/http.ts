import { NextResponse } from "next/server";

export function json(body: unknown, status = 200) {
  return NextResponse.json(body, {
    status,
    headers: { "Cache-Control": "no-store" },
  });
}

export function apiError(status: number, code: string, message: string, retryAfterSec?: number) {
  return json({ error: { code, message, ...(retryAfterSec ? { retryAfterSec } : {}) } }, status);
}

export function logRoute(info: Record<string, string | number | boolean | null>) {
  console.info(JSON.stringify({ t: Date.now(), ...info }));
}
