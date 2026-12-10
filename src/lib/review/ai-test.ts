import { buildAnalysis } from "../analysis/engine";
import { validateAnalysis, type AnalysisV2 } from "../analysis/schema";
import { llmConfig } from "../config";
import { readSample } from "../samples";
import type { ReviewBody, Role, SampleId } from "../types";
import { THINKING_LEVEL } from "./llm";
import { newTrace, reviewDocument, type ReviewTrace } from "./run";

/** Per-role result of one real AI run beside the rules-only baseline. Contains only the fictional sample, never user text. */
export type AiTestRole = {
  role: Role;
  ai_called: boolean;
  ai_passed: boolean;
  failure: string | null;
  body_mode: ReviewBody["mode"];
  trace: ReviewTrace;
  final_findings: ReviewBody["findings"];
  analysis: AnalysisV2;
  analysis_validation: { ok: boolean; errors: string[] };
  rules_only: AnalysisV2;
  ratio: { clauses: number; rules_only: number; ai_only: number; rules_plus_ai: number; ai_raised: number; ai_lower_kept_rule: number; ai_held: number };
  diff: { clause: string; rules: string; final: string; ai_colors: string | null; decision: string; raised_by_interaction: string[] }[];
};

export type AiTestReport = {
  kind: "nda-brief-ai-test";
  sample: SampleId;
  started_at: string;
  finished_at: string;
  model: string;
  fallback_model: string;
  thinking_level: string;
  live: boolean;
  note: string;
  roles: AiTestRole[];
};

const brief = (a: AnalysisV2, id: string) => {
  const c = a.clauses.find((x) => x.clause_id === id);
  return c ? `${c.risk_level ?? "HOLD"}/${c.negotiation_tier ?? "-"}/${c.judgment_status}` : "-";
};

async function runRole(text: string, role: Role, deadlineMs: number): Promise<AiTestRole> {
  const config = llmConfig();
  const trace = newTrace("enrich", config.model);
  const [body, baseline] = await Promise.all([
    reviewDocument({ text, role, purpose: "report", prepared: false, confidentialityOnly: false, aiMode: "enrich", trace, deadlineMs }),
    reviewDocument({ text, role, purpose: "report", prepared: true, confidentialityOnly: false }),
  ]);
  const analysis = buildAnalysis(body, text);
  const rulesOnly = buildAnalysis(baseline, text);
  const called = trace.calls.length > 0;
  const okCalls = trace.calls.filter((c) => c.ok && c.parsed).length;
  const sources = body.findings.map((f) => f.source);
  const passed = called && okCalls > 0 && body.mode === "live" && sources.includes("rules+ai");
  const failure = !config.live
    ? "AI 키가 없거나 mock 모드라 Gemini를 호출하지 않았습니다."
    : !called
      ? "Gemini 호출이 시작되지 않았습니다."
      : !passed
        ? `Gemini 결과를 쓰지 못했습니다 (mode=${body.mode}, 호출 ${trace.calls.length}건 중 성공·파싱 ${okCalls}건).`
        : null;
  const v = validateAnalysis(analysis);
  return {
    role,
    ai_called: called,
    ai_passed: passed,
    failure,
    body_mode: body.mode,
    trace,
    final_findings: body.findings,
    analysis,
    analysis_validation: { ok: v.ok, errors: v.errors },
    rules_only: rulesOnly,
    ratio: {
      clauses: body.findings.length,
      rules_only: sources.filter((s) => s === "rules" || s === "prepared").length,
      ai_only: sources.filter((s) => s === "ai").length,
      rules_plus_ai: sources.filter((s) => s === "rules+ai").length,
      ai_raised: trace.merge.filter((m) => m.decision.includes("AI가")).length,
      ai_lower_kept_rule: trace.merge.filter((m) => m.decision.includes("AI는")).length,
      ai_held: trace.validation.held.length,
    },
    diff: analysis.clauses.map((c) => {
      const m = trace.merge.find((x) => body.chunks.find((ch) => ch.id === x.clause_id)?.stableId === c.clause_id);
      return {
        clause: c.title,
        rules: brief(rulesOnly, c.clause_id),
        final: brief(analysis, c.clause_id),
        ai_colors: m?.ai ? `${m.ai.receiving}/${m.ai.disclosing}/${m.ai.mutual}` : null,
        decision: m?.decision ?? "-",
        raised_by_interaction: c.interactions.filter((x) => x.changes_risk).map((x) => `${x.for_party}: ${x.effect.slice(0, 80)}`),
      };
    }),
  };
}

/** Admin-only: a real model run on a fictional sample, for both parties, with the full trace. */
export async function runAiTest(sample: SampleId = "toxic"): Promise<AiTestReport> {
  const started = new Date().toISOString();
  const text = readSample(sample);
  const config = llmConfig();
  // One role after the other: fewer concurrent calls against the per-minute quota.
  const roles: AiTestRole[] = [];
  for (const role of ["receiving", "disclosing"] as Role[]) roles.push(await runRole(text, role, 120_000));
  return {
    kind: "nda-brief-ai-test",
    sample,
    started_at: started,
    finished_at: new Date().toISOString(),
    model: config.live ? config.model : "mock",
    fallback_model: config.fallbackModel,
    thinking_level: THINKING_LEVEL,
    live: config.live,
    note: "가상 샘플 문서만 사용합니다. 결과는 저장하지 않고 이 응답으로만 내려보냅니다. ai_passed가 false면 AI 테스트는 통과가 아닙니다.",
    roles,
  };
}
