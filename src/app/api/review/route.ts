import { after } from "next/server";
import { llmConfig } from "@/lib/config";
import { recordUsage } from "@/lib/usage";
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
    return apiError(400, "too_short", "본문을 입력해 주십시오.");
  }
  const text = typeof body.text === "string" ? body.text : "";
  if (text.trim().length < MIN_CHARS) return apiError(400, "too_short", "본문은 80자 이상 입력해 주십시오.");
  if (text.length > MAX_CHARS) return apiError(400, "too_long", "본문은 12,000자 이하로 입력해 주십시오.");
  if (findPersonalInfo(text)) return apiError(400, "personal_info", "이메일 또는 전화번호가 포함되어 있습니다. 해당 정보를 삭제한 후 다시 시도해 주십시오.");
  const sampleId = typeof body.sampleId === "string" ? body.sampleId : undefined;
  const prepared = isExactSample(sampleId, text);
  if (!prepared) {
    const limit = rateLimit(clientIp(request), "review");
    if (!limit.ok) return apiError(429, "rate_limited", `약 ${limit.retryAfterSec}초 후 다시 시도해 주십시오.`, limit.retryAfterSec);
    if (llmConfig().live) {
      const cap = takeDailySlot();
      if (!cap.ok) return apiError(429, "rate_limited", "오늘 검토 한도에 도달했습니다. 잠시 후 다시 시도해 주십시오.", cap.retryAfterSec);
    }
  }
  const result = await reviewDocument({
    text,
    role: roleOf(body.role),
    purpose: purposeOf(body.purpose),
    prepared,
    confidentialityOnly: body.confidentialityOnly === true,
  });
  after(() =>
    recordUsage(request, {
      kind: "review",
      sample: prepared,
      chars: text.length,
      role: result.role,
      purpose: result.purpose,
      mode: result.mode,
      red: result.summary.red,
      yellow: result.summary.yellow,
      green: result.summary.green,
    }),
  );
  logRoute({ route: "review", ok: true, mode: result.mode, chars: text.length, ms: Date.now() - started, deduped: result.deduped });
  return json(result);
}
