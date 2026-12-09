import { createHash, timingSafeEqual } from "node:crypto";
import { cookies } from "next/headers";

export const ADMIN_COOKIE = "nda_admin";
export const ADMIN_MAX_AGE = 60 * 60 * 12;

/** True when ADMIN_PASSWORD is set on the server. */
export function adminConfigured() {
  return Boolean(process.env.ADMIN_PASSWORD);
}

/** The cookie value for a password. The password itself never goes in the cookie. */
export function adminToken(password: string) {
  return createHash("sha256").update(`nda-brief-admin:${password}`).digest("hex");
}

function same(a: string, b: string) {
  const x = Buffer.from(a);
  const y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
}

export function passwordMatches(password: string) {
  const expected = process.env.ADMIN_PASSWORD;
  return Boolean(expected) && same(adminToken(password), adminToken(expected!));
}

/** True when this request carries a valid admin cookie. */
export async function isAdmin() {
  const expected = process.env.ADMIN_PASSWORD;
  if (!expected) return false;
  const value = (await cookies()).get(ADMIN_COOKIE)?.value ?? "";
  return same(value, adminToken(expected));
}
