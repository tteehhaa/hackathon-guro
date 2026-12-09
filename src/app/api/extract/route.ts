import { extractUpload } from "@/lib/review/extract";
import { clientIp, rateLimit } from "@/lib/review/ratelimit";
import { apiError, json, logRoute } from "@/lib/http";

export const maxDuration = 60;

export async function POST(request: Request) {
  const started = Date.now();
  const limit = rateLimit(clientIp(request), "extract");
  if (!limit.ok) {
    return apiError(429, "rate_limited", `약 ${limit.retryAfterSec}초 후 다시 시도해 주십시오.`, limit.retryAfterSec);
  }
  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    return apiError(400, "no_file", "파일을 선택해 주십시오.");
  }
  const file = form.get("file");
  if (!(file instanceof File) || file.size === 0) return apiError(400, "no_file", "파일을 선택해 주십시오.");
  const result = await extractUpload(file);
  logRoute({
    route: "extract",
    ok: result.ok,
    mode: result.ok ? result.source : result.code,
    bytes: file.size,
    chars: result.ok ? result.chars : 0,
    ms: Date.now() - started,
  });
  if (!result.ok) return apiError(result.status, result.code, result.message);
  return json({ text: result.text, source: result.source, chars: result.chars, pages: result.pages, warnings: result.warnings });
}
