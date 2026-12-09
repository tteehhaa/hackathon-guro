import { NextResponse } from "next/server";
import { ADMIN_COOKIE, ADMIN_MAX_AGE, adminToken, passwordMatches } from "@/lib/admin";
import { clientIp, rateLimit } from "@/lib/review/ratelimit";

export async function POST(request: Request) {
  const back = new URL("/admin", request.url);
  const limit = rateLimit(clientIp(request), "admin-login", 10);
  if (!limit.ok) {
    back.searchParams.set("e", "wait");
    return NextResponse.redirect(back, 303);
  }
  const form = await request.formData().catch(() => null);
  const password = String(form?.get("password") ?? "");
  if (!passwordMatches(password)) {
    back.searchParams.set("e", "wrong");
    return NextResponse.redirect(back, 303);
  }
  const response = NextResponse.redirect(back, 303);
  response.cookies.set(ADMIN_COOKIE, adminToken(password), {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "strict",
    path: "/",
    maxAge: ADMIN_MAX_AGE,
  });
  return response;
}
