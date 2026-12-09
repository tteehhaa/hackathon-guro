import { llmConfig } from "@/lib/config";
import { apiError, json, logRoute } from "@/lib/http";
import { findPersonalInfo } from "@/lib/privacy/personal";
import { reviewDocument } from "@/lib/review/run";
import { clientIp, rateLimit, takeDailySlot } from "@/lib/review/ratelimit";
import { isExactSample } from "@/lib/samples";
import { MAX_CHARS, MIN_CHARS, type Purpose, type Role } from "@/lib/types";

export const maxDuration = 60;

function roleOf(value: unknown): Role {
  return value === "disclosing" || value === "mutual" || value === "receiving" ? value : "receiving";
}

function purposeOf(value: unknown): Purpose {
  return value === "amend" || value === "report" || value === "sign" ? value : "sign";
}

export async function POST(request: Request) {
  const started = Date.now();
  let body: { text?: unknown; role?: unknown; purpose?: unknown; sampleId?: unknown; confidentialityOnly?: unknown };
  try {
    body = await request.json();
  } catch {
    return apiError(400, "too_short", "글을 넣습니다.");
  }
  const text = typeof body.text === "string" ? body.text : "";
  if (text.trim().length < MIN_CHARS) return apiError(400, "too_short", "글이 짧습니다. 80자 이상이 필요합니다.");
  if (text.length > MAX_CHARS) return apiError(400, "too_long", "문서가 깁니다. 12,000자 이하입니다.");
  if (findPersonalInfo(text)) return apiError(400, "personal_info", "이메일·전화 모양이 있습니다. 가상 문서만 사용합니다.");
  const sampleId = typeof body.sampleId === "string" ? body.sampleId : undefined;
  const prepared = isExactSample(sampleId, text);
  if (!prepared) {
    const limit = rateLimit(clientIp(request), "review");
    if (!limit.ok) return apiError(429, "rate_limited", `약 ${limit.retryAfterSec}초 뒤에 다시 시도합니다.`, limit.retryAfterSec);
    if (llmConfig().live) {
      const cap = takeDailySlot();
      if (!cap.ok) return apiError(429, "rate_limited", "오늘 검토 한도에 도달했습니다. 잠시 뒤 다시 시도합니다.", cap.retryAfterSec);
    }
  }
  const result = await reviewDocument({
    text,
    role: roleOf(body.role),
    purpose: purposeOf(body.purpose),
    prepared,
    confidentialityOnly: body.confidentialityOnly === true,
  });
  logRoute({ route: "review", ok: true, mode: result.mode, chars: text.length, ms: Date.now() - started, deduped: result.deduped });
  return json(result);
}
