type Bucket = number[];

const buckets = new Map<string, Bucket>();
let capDay = "";
let capCount = 0;

export function rateLimit(ip: string, bucket: string, limit = 5, windowMs = 10 * 60 * 1000) {
  const key = `${bucket}:${ip}`;
  const now = Date.now();
  const prev = (buckets.get(key) ?? []).filter((time) => now - time < windowMs);
  if (prev.length >= limit) {
    const retryAfterSec = Math.max(1, Math.ceil((prev[0]! + windowMs - now) / 1000));
    buckets.set(key, prev);
    return { ok: false, retryAfterSec };
  }
  prev.push(now);
  buckets.set(key, prev);
  return { ok: true, retryAfterSec: 0 };
}

export function takeDailySlot(): { ok: boolean; retryAfterSec: number } {
  const cap = Number(process.env.REVIEW_DAILY_CAP || 60);
  const day = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Seoul" }).format(new Date());
  if (day !== capDay) {
    capDay = day;
    capCount = 0;
  }
  if (capCount >= cap) return { ok: false, retryAfterSec: 3600 };
  capCount += 1;
  return { ok: true, retryAfterSec: 0 };
}

export function clientIp(request: Request): string {
  const forwarded = request.headers.get("x-forwarded-for");
  if (forwarded) return forwarded.split(",")[0]?.trim() || "local";
  return "local";
}
