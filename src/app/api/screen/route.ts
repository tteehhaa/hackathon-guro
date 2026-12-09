import { llmConfig } from "@/lib/config";
import { askScreenHint } from "@/lib/review/llm";
import { apiError, json, logRoute } from "@/lib/http";
import { isExactSample } from "@/lib/samples";
import { screenDocument } from "@/lib/screen";
import { MAX_CHARS, MIN_CHARS } from "@/lib/types";

export const maxDuration = 60;

export async function POST(request: Request) {
  const started = Date.now();
  let body: { text?: unknown; consent?: unknown; sampleId?: unknown };
  try {
    body = await request.json();
  } catch {
    return apiError(400, "too_short", "글을 붙여 넣어 주세요.");
  }
  const text = typeof body.text === "string" ? body.text : "";
  const sampleId = typeof body.sampleId === "string" ? body.sampleId : undefined;
  const allowed = body.consent === true || isExactSample(sampleId, text);
  if (!allowed) return apiError(400, "consent_required", "가상 또는 공개 문서만 올린다는 동의가 필요해요.");
  if (text.trim().length < MIN_CHARS) return apiError(400, "too_short", "글이 너무 짧아요. 80자 이상 넣어 주세요.");
  if (text.length > MAX_CHARS) return apiError(400, "too_long", "문서가 너무 길어요(12,000자 이하).");
  const report = screenDocument(text);
  if (llmConfig().screenAi && llmConfig().live && report.isNda.verdict === "ambiguous" && report.isNda.decidedBy === "score") {
    const hint = await askScreenHint(text.slice(0, 2000));
    if (hint) {
      report.optionalAiUsed = true;
      report.isNda.verdict = hint.nda ? "nda" : "not_nda";
      report.isNda.decidedBy = "score";
      if (hint.structure !== "unknown") report.partyStructure = hint.structure;
      report.actions = hint.nda ? ["proceed"] : report.confidentialityClauseOnly ? ["review_confidentiality_only", "stop"] : ["stop"];
    }
  }
  logRoute({ route: "screen", ok: true, mode: report.isNda.verdict, chars: text.length, ms: Date.now() - started });
  return json(report);
}
