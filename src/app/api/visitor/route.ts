import { apiError, json } from "@/lib/http";
import { saveVisitorEmail, validEmail, visitorIdOf } from "@/lib/usage";

export async function POST(request: Request) {
  const visitorId = visitorIdOf(request);
  if (!visitorId) return apiError(400, "bad_request", "잠시 후 다시 시도해 주십시오.");
  let body: { email?: unknown; consent?: unknown };
  try {
    body = await request.json();
  } catch {
    return apiError(400, "bad_request", "이메일을 확인해 주십시오.");
  }
  const email = typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
  if (body.consent !== true) return apiError(400, "consent_required", "이메일 수집·이용에 동의해 주십시오.");
  if (!validEmail(email)) return apiError(400, "bad_email", "이메일 형식을 확인해 주십시오.");
  const saved = await saveVisitorEmail(request, visitorId, email).catch(() => false);
  if (!saved) return apiError(503, "unavailable", "지금은 저장할 수 없습니다. 잠시 후 다시 시도해 주십시오.");
  return json({ ok: true });
}
