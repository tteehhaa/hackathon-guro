import { after } from "next/server";
import { llmConfig } from "@/lib/config";
import { recordUsage } from "@/lib/usage";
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
    return apiError(400, "too_short", "본문을 입력해 주십시오.");
  }
  const text = typeof body.text === "string" ? body.text : "";
  const sampleId = typeof body.sampleId === "string" ? body.sampleId : undefined;
  const allowed = body.consent === true || isExactSample(sampleId, text);
  if (!allowed) return apiError(400, "consent_required", "문서 확인 항목에 동의해 주십시오.");
  if (text.trim().length < MIN_CHARS) return apiError(400, "too_short", "본문은 80자 이상 입력해 주십시오.");
  if (text.length > MAX_CHARS) return apiError(400, "too_long", "본문은 12,000자 이하로 입력해 주십시오.");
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
  after(() =>
    recordUsage(request, {
      kind: "screen",
      sample: Boolean(sampleId),
      chars: text.length,
      verdict: report.isNda.verdict,
      structure: report.partyStructure,
    }),
  );
  logRoute({ route: "screen", ok: true, mode: report.isNda.verdict, chars: text.length, ms: Date.now() - started });
  return json(report);
}
