import { llmConfig } from "@/lib/config";
import { apiError, json, logRoute } from "@/lib/http";
import { findPersonalInfo } from "@/lib/privacy/personal";
import { sha256Hex } from "@/lib/sha256";
import { reviewDocument } from "@/lib/review/run";
import { normalizeText } from "@/lib/review/normalize";
import { clientIp, rateLimit } from "@/lib/review/ratelimit";
import { buildAnalysis } from "@/lib/analysis/engine";
import { IdempotencyConflictError, submitAnalysis } from "@/lib/analysis/jobs";
import { MODE_POLICY } from "@/lib/analysis/policy";
import { ENGINE_RULESET_VERSION, SCHEMA_VERSION, SERVICE_MODES, type ServiceMode } from "@/lib/analysis/schema";
import { analysisStore } from "@/lib/analysis/store";
import { MAX_CHARS, MIN_CHARS, PROMPT_VERSION, RULES_VERSION, type Purpose, type Role } from "@/lib/types";

export const maxDuration = 60;

/** No accounts yet: the owner is a hash of the client address. Replace with user/org ids when auth exists. */
function ownerOf(request: Request) {
  return `anon_${sha256Hex(clientIp(request)).slice(0, 16)}`;
}

const roleOf = (v: unknown): Role => (v === "disclosing" || v === "mutual" ? v : "receiving");
const purposeOf = (v: unknown): Purpose => (v === "amend" || v === "report" ? v : "sign");
const lawOf = (v: unknown) => (typeof v === "string" && v.trim() ? v.trim().slice(0, 80) : null);

export async function POST(request: Request) {
  const started = Date.now();
  let body: Record<string, unknown>;
  try {
    body = await request.json();
  } catch {
    return apiError(400, "too_short", "본문을 입력해 주십시오.");
  }
  const raw = typeof body.text === "string" ? body.text : "";
  if (raw.trim().length < MIN_CHARS) return apiError(400, "too_short", "본문은 80자 이상 입력해 주십시오.");
  if (raw.length > MAX_CHARS) return apiError(400, "too_long", "본문은 12,000자 이하로 입력해 주십시오.");
  if (findPersonalInfo(raw)) return apiError(400, "personal_info", "이메일 또는 전화번호가 포함되어 있습니다. 해당 정보를 삭제한 후 다시 시도해 주십시오.");
  const mode = (SERVICE_MODES as readonly string[]).includes(String(body.serviceMode)) ? (body.serviceMode as ServiceMode) : "SAAS";
  if (!MODE_POLICY[mode].enabled) return apiError(403, "mode_disabled", "이 서비스 모드는 사용할 수 없습니다.");

  const text = normalizeText(raw);
  const role = roleOf(body.role);
  const purpose = purposeOf(body.purpose);
  const governingLaw = lawOf(body.governingLaw);
  const confidentialityOnly = body.confidentialityOnly === true;
  const ownerId = ownerOf(request);
  const documentId = `doc_${sha256Hex(text).slice(0, 16)}`;
  const model = llmConfig().live ? llmConfig().model : "mock";
  const idempotencyKey = request.headers.get("idempotency-key") ?? (typeof body.idempotencyKey === "string" ? body.idempotencyKey.slice(0, 128) : null);
  const reanalyzeNonce = body.reanalyze === true ? (idempotencyKey ?? `${Date.now()}`) : null;

  const store = await analysisStore();
  try {
    const out = await submitAnalysis(
      store,
      {
        ownerId,
        documentId,
        reviewingParty: role,
        governingLaw,
        purpose,
        settings: { confidentialityOnly, serviceMode: mode },
        engine: { model, prompt: PROMPT_VERSION, ruleset: `${RULES_VERSION}+${ENGINE_RULESET_VERSION}`, schema: SCHEMA_VERSION },
        reanalyzeNonce,
      },
      async () => {
        const limit = rateLimit(clientIp(request), "analysis");
        if (!limit.ok) throw new Error("rate_limited");
        const review = await reviewDocument({ text, role, purpose, prepared: false, confidentialityOnly });
        const calls = review.findings.some((f) => f.source === "ai") ? 1 : 0;
        return { analysis: buildAnalysis(review, text, { documentId, governingLaw, serviceMode: mode }), costUnits: calls };
      },
      { idempotencyKey, wait: true },
    );
    logRoute({ route: "analysis", ok: out.job.status === "COMPLETED", status: out.job.status, replayed: out.replayed, ms: Date.now() - started });
    const status = out.job.status === "COMPLETED" ? 200 : out.job.status === "FAILED" ? 502 : 202;
    return json({ job: { id: out.job.id, status: out.job.status, attempts: out.job.attempts, error: out.job.error }, replayed: out.replayed, analysis: out.analysis }, status);
  } catch (error) {
    if (error instanceof IdempotencyConflictError) return apiError(409, "idempotency_conflict", "같은 요청 키로 다른 요청을 보냈습니다.");
    throw error;
  }
}

export async function GET(request: Request) {
  const url = new URL(request.url);
  const ownerId = ownerOf(request);
  const store = await analysisStore();
  const jobId = url.searchParams.get("job");
  if (jobId) {
    const job = await store.get(ownerId, jobId);
    if (!job) return apiError(404, "not_found", "작업을 찾을 수 없습니다.");
    const analysis = job.analysisId ? await store.getAnalysis(ownerId, job.analysisId) : null;
    return json({ job: { id: job.id, status: job.status, attempts: job.attempts, error: job.error }, analysis });
  }
  const documentId = url.searchParams.get("document");
  if (documentId) return json({ versions: await store.listAnalyses(ownerId, documentId) });
  return apiError(400, "bad_request", "job 또는 document를 지정해 주십시오.");
}
