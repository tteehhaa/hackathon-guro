import { llmConfig } from "../config";
import { maskText } from "../privacy/mask";
import { chunkDocument, type Chunk } from "./chunk";
import { docHash, reviewKey } from "./fingerprint";
import { normalizeText } from "./normalize";
import { generateReview, type LlmFailure, type LlmText } from "./llm";
import { systemPrompt, userPrompt as userPromptFor, type PromptContext } from "./prompt";
import { levelFields } from "./level";
import { applyInteractions, relevel } from "./interactions";
import { REVIEW_DEADLINE_MS, groupCountFor, splitGroups } from "./budget";
import { findingsFromRules, summarize } from "./rules-lite";
import { confidentialityChunks } from "../screen";
import { emptyReport, parseModelJson, validateAiFindings, type ValidationReport } from "./validate";
import {
  AI_NOTICE,
  DISCLAIMER,
  MAX_CHUNKS,
  PROMPT_VERSION,
  RULES_VERSION,
  type Color,
  type Finding,
  type Purpose,
  type ReviewBody,
  type Role,
} from "../types";

const inflight = new Map<string, Promise<ReviewBody>>();

/**
 * gaps: rules decide; the model only sees clauses no rule matched (public default).
 * enrich: rules detect first; the model reads the whole contract and analyzes every clause in context.
 */
export type AiMode = "gaps" | "enrich";

/** Everything an admin needs to audit one AI review: exact input, raw output, validation and merge decisions. */
export type ReviewTrace = {
  mode: AiMode;
  model: string;
  prompt_version: string;
  system_prompt: string;
  calls: {
    clause_ids: number[];
    /** Model that gave this result (the fallback model when the main one was overloaded). */
    model: string | null;
    fallback_from: { model: string; status: number; error: string | null } | null;
    user_prompt: string;
    ok: boolean;
    status: number;
    kind: string | null;
    ms: number;
    finish_reason: string | null;
    usage: Record<string, number> | null;
    api_error: string | null;
    raw_text: string | null;
    parsed: boolean;
    parse_error: string | null;
    retried: boolean;
  }[];
  validation: ValidationReport;
  merge: { clause_id: number; rule: Record<Role, Color> | null; ai: Record<Role, Color> | null; final: Record<Role, Color> | null; decision: string }[];
};

export function newTrace(mode: AiMode, model: string): ReviewTrace {
  return { mode, model, prompt_version: PROMPT_VERSION, system_prompt: systemPrompt(), calls: [], validation: emptyReport(), merge: [] };
}

const SEVERITY: Record<Color, number> = { red: 3, yellow: 2, green: 1, review: 0 };
const ROLES: Role[] = ["disclosing", "receiving", "mutual"];

/**
 * Rule + model merge for one clause. The model may raise a risk colour with verified evidence;
 * it may not lower one (a person decides that), and it may not decide a clause carrying an injected instruction.
 */
function mergeClause(rule: Finding | undefined, ai: Finding | undefined, role: Role): { finding: Finding | undefined; decision: string } {
  if (!ai) return { finding: rule, decision: "AI 결과 없음: 규칙 결과 사용" };
  if (!rule) return { finding: ai, decision: "규칙 결과 없음: AI 결과 사용" };
  const held = ai.detail?.judgment_status === "HOLD";
  const injected = held && /지시문/.test(ai.detail?.status_reason ?? "");
  if (injected) {
    const review: Record<Role, Color> = { disclosing: "review", receiving: "review", mutual: "review" };
    return {
      finding: { ...ai, issue_type: "unusual_obligation", colors: review, color: "review", suggestion: "", checks: [], source: "rules+ai", signals: { rule: rule.colors, ai: ai.colors } },
      decision: "조항 안에 검토 지시문이 있어 판단 보류",
    };
  }
  if (held || !ai.detail || !ai.quote_span) return { finding: rule, decision: "AI 근거가 원문에서 확인되지 않아 규칙 결과 유지" };
  const colors = { ...rule.colors };
  const notes: string[] = [];
  for (const key of ROLES) {
    const r = rule.colors[key];
    const a = ai.colors[key];
    if (a === "review") continue;
    if (SEVERITY[a] > SEVERITY[r]) {
      colors[key] = a;
      notes.push(`${key}: AI가 ${r}→${a}로 높임`);
    } else if (SEVERITY[a] < SEVERITY[r]) notes.push(`${key}: AI는 ${a}, 규칙 ${r} 유지`);
  }
  const color = colors[role];
  const detail = { ...ai.detail };
  // The model's priority was written for its own colour. If the final colour is more severe, recompute from the merged risk.
  if (SEVERITY[color] > SEVERITY[ai.colors[role]]) {
    detail.negotiation_priority = null;
    detail.priority_reason = "";
    detail.revision_options = null;
  }
  const fields = levelFields(color, ai.suggestion || rule.suggestion, [...new Set([...ai.checks, ...rule.checks])]);
  return {
    finding: {
      ...ai,
      issue_type: rule.issue_type !== "other" ? rule.issue_type : ai.issue_type,
      issue: rule.issue_type !== "other" ? rule.issue : ai.issue,
      colors,
      color,
      suggestion: fields.suggestion,
      checks: fields.checks,
      detail,
      source: "rules+ai",
      signals: { rule: rule.colors, ai: ai.colors },
    },
    decision: notes.length ? notes.join("; ") : "규칙과 AI 판단 일치",
  };
}

async function enrichReview(
  text: string,
  role: Role,
  purpose: Purpose,
  confidentialityOnly: boolean,
  signal: AbortSignal,
  deadlineMs: number,
  trace?: ReviewTrace,
): Promise<ReviewBody> {
  const started = Date.now();
  const remaining = () => deadlineMs - (Date.now() - started);
  const chunks = selectChunks(text, confidentialityOnly);
  const ruled = findingsFromRules(text, role, "rules", confidentialityOnly);
  const ruledById = new Map(ruled.findings.map((finding) => [finding.clause_id, finding]));
  const { map, sent } = maskedChunks(chunks);
  const context: PromptContext = {
    document: sent,
    // Signals already carry the clause-interaction pass, with its reasons, so the model sees why a colour was raised.
    signals: applyInteractions(ruled.findings, chunks.map((chunk) => ({ id: chunk.id, number: chunk.number, text: chunk.text }))).map((finding) => ({
      clause_id: finding.clause_id,
      issue_type: finding.issue_type,
      colors: finding.colors,
      notes: (finding.interactions ?? []).map((x) => ({ for_party: x.for_party, raised: x.raised, effect: x.effect })),
    })),
  };
  const doc = { text, ids: new Set(chunks.map((chunk) => chunk.id)) };
  const report = trace?.validation ?? emptyReport();
  // Three clauses per call: each finding carries a full structured detail, so output (and thinking) needs room.
  const groups = splitGroups(sent, Math.max(1, Math.ceil(sent.length / 3)));
  const callGroup = async (group: Chunk[], retried: boolean): Promise<LlmText | LlmFailure> => {
    const budget = Math.min(90_000, remaining() - 2500);
    const at = Date.now();
    const result: LlmText | LlmFailure = signal.aborted || budget < 5000
      ? { ok: false, status: 504, kind: "timeout" }
      : await generateReview(role, group, budget, signal, context, 16_384);
    if (trace) {
      let parsed = false;
      let parseError: string | null = null;
      if (result.ok) {
        try {
          parseModelJson(result.text);
          parsed = true;
        } catch (error) {
          parseError = (error as Error).message.slice(0, 200);
        }
      }
      trace.calls.push({
        clause_ids: group.map((chunk) => chunk.id),
        model: result.meta?.model ?? null,
        fallback_from: result.meta?.fallbackFrom ?? null,
        user_prompt: userPromptFor(role, group, context),
        ok: result.ok,
        status: result.status,
        kind: result.ok ? null : result.kind,
        ms: Date.now() - at,
        finish_reason: result.meta?.finishReason ?? null,
        usage: result.meta?.usage ?? null,
        api_error: result.meta?.error ?? null,
        raw_text: result.ok ? result.text : null,
        parsed,
        parse_error: parseError,
        retried,
      });
    }
    return result;
  };
  let results = await Promise.all(groups.map((group) => callGroup(group, false)));
  // Retry once on a server error or a per-minute quota hit (after a short wait), never on a 4xx request error.
  const retryAt = results.flatMap((result, index) => (!result.ok && ((result.kind === "http" && result.status >= 500) || result.kind === "rate") ? [index] : []));
  if (retryAt.some((index) => results[index]?.ok === false && (results[index] as LlmFailure).kind === "rate")) await sleep(6000);
  if (retryAt.length > 0 && remaining() > 15_000 && !signal.aborted) {
    const retried = await Promise.all(retryAt.map((index) => callGroup(groups[index] ?? [], true)));
    results = results.slice();
    retryAt.forEach((index, offset) => {
      const next = retried[offset];
      if (next) results[index] = next;
    });
  }
  const modelById = new Map<number, Finding>();
  for (const result of results) {
    if (!result.ok) continue;
    let raw: unknown;
    try {
      raw = parseModelJson(result.text);
    } catch {
      report.rejected.push({ clause_id: null, reason: "응답을 JSON으로 읽지 못했습니다." });
      continue;
    }
    const validated = validateAiFindings(raw, chunks, map, role, { doc, report });
    for (const finding of validated.findings) modelById.set(finding.clause_id, finding);
  }
  if (modelById.size === 0) {
    const failed = results.find((result) => !result.ok) as LlmFailure | undefined;
    return fallbackBody(text, role, purpose, confidentialityOnly, failed ? errorCodeOf(failed) : "parse");
  }
  const findings: Finding[] = [];
  let lowered = 0;
  for (const chunk of chunks) {
    const rule = ruledById.get(chunk.id);
    const ai = modelById.get(chunk.id);
    const merged = mergeClause(rule, ai, role);
    if (merged.decision.includes("AI는")) lowered += 1;
    trace?.merge.push({ clause_id: chunk.id, rule: rule?.colors ?? null, ai: ai?.colors ?? null, final: merged.finding?.colors ?? null, decision: merged.decision });
    if (merged.finding) findings.push(merged.finding);
  }
  const notices = [...ruled.notices, "규칙 탐지 후 AI가 계약 전체 문맥으로 조항을 분석했습니다."];
  if (lowered) notices.push("AI가 위험을 더 낮게 본 조항은 규칙 판정을 유지했습니다. 사람 확인이 필요합니다.");
  const answered = [...new Set(results.flatMap((result) => (result.ok && result.meta?.model ? [result.meta.model] : [])))];
  if (answered.some((model) => model !== llmConfig().model)) notices.push(`주 모델이 혼잡해 일부 조항은 ${answered.filter((m) => m !== llmConfig().model).join(", ")} 모델로 분석했습니다.`);
  return pack(text, role, purpose, chunks, findings, "live", "규칙 탐지 + AI 문맥 분석", answered.join("+") || llmConfig().model, notices, confidentialityOnly, null);
}

function errorCodeOf(failure: LlmFailure) {
  return failure.kind === "rate" ? "rate_limited" : failure.kind === "timeout" ? "timeout" : failure.kind === "auth" ? "auth" : failure.kind === "model_not_found" ? "model_not_found" : "http";
}

function sleep(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function selectChunks(text: string, confidentialityOnly: boolean) {
  const all = chunkDocument(text).slice(0, MAX_CHUNKS);
  if (!confidentialityOnly) return all;
  const ids = new Set(confidentialityChunks(text).map((chunk) => chunk.id));
  return all.filter((chunk) => ids.has(chunk.id));
}

function maskedChunks(chunks: Chunk[]) {
  const map = new Map<number, { text: string; restore: (value: string) => string }>();
  const sent: Chunk[] = chunks.map((chunk) => {
    const masked = maskText(chunk.text);
    map.set(chunk.id, masked);
    return { ...chunk, text: masked.text, body: masked.text };
  });
  return { map, sent };
}

function pack(
  text: string,
  role: Role,
  purpose: Purpose,
  chunks: Chunk[],
  findings: Finding[],
  mode: ReviewBody["mode"],
  modeLabel: string,
  model: string,
  notices: string[],
  confidentialityOnly: boolean,
  errorCode: string | null = null,
): ReviewBody {
  const linked = applyInteractions(findings, chunks.map((chunk) => ({ id: chunk.id, number: chunk.number, text: chunk.text }))).map((finding) => relevel(finding, role));
  const sorted = [...linked].sort((a, b) => a.clause_id - b.clause_id || a.issue_type.localeCompare(b.issue_type));
  const hash = docHash(text);
  return {
    mode,
    modeLabel,
    disclaimer: DISCLAIMER,
    aiNotice: AI_NOTICE,
    docHash: hash,
    reviewKey: `${reviewKey(hash, role, PROMPT_VERSION, model)}${confidentialityOnly ? ":clause" : ""}`,
    promptVersion: PROMPT_VERSION,
    model,
    deduped: false,
    role,
    purpose,
    confidentialityOnly,
    chunks: [...chunks].sort((a, b) => a.id - b.id).map((chunk) => ({ id: chunk.id, stableId: chunk.stableId, number: chunk.number, heading: chunk.heading, start: chunk.start, end: chunk.end })),
    findings: sorted.map((finding) => ({ ...finding, color: finding.colors[role] })),
    summary: summarize(sorted, role),
    summaryByRole: {
      disclosing: summarize(sorted, "disclosing"),
      receiving: summarize(sorted, "receiving"),
      mutual: summarize(sorted, "mutual"),
    },
    notices,
    rulesVersion: RULES_VERSION,
    errorCode,
  };
}

function rulesBody(
  text: string,
  role: Role,
  purpose: Purpose,
  source: Finding["source"],
  mode: ReviewBody["mode"],
  modeLabel: string,
  model: string,
  confidentialityOnly: boolean,
  extraNotices: string[] = [],
  errorCode: string | null = null,
) {
  const ruled = findingsFromRules(text, role, source, confidentialityOnly);
  return pack(
    text,
    role,
    purpose,
    ruled.chunks,
    ruled.findings,
    mode,
    modeLabel,
    model,
    [...ruled.notices, ...extraNotices],
    confidentialityOnly,
    errorCode,
  );
}

function fallbackBody(
  text: string,
  role: Role,
  purpose: Purpose,
  confidentialityOnly: boolean,
  errorCode: string,
) {
  const limited = errorCode === "rate_limited";
  return rulesBody(
    text,
    role,
    purpose,
    "rules",
    "fallback",
    limited ? "규칙 판단 (AI 한도 초과)" : "규칙 판단",
    llmConfig().model,
    confidentialityOnly,
    [limited ? "사용량 한도로 규칙 판정입니다." : "규칙 판정입니다."],
    errorCode,
  );
}

async function liveReview(
  text: string,
  role: Role,
  purpose: Purpose,
  confidentialityOnly: boolean,
  signal: AbortSignal,
): Promise<ReviewBody> {
  const started = Date.now();
  const remaining = () => REVIEW_DEADLINE_MS - (Date.now() - started);
  const chunks = selectChunks(text, confidentialityOnly);
  const ruled = findingsFromRules(text, role, "rules", confidentialityOnly);
  const ruledById = new Map(ruled.findings.map((finding) => [finding.clause_id, finding]));
  const open = chunks.filter((chunk) => ruledById.get(chunk.id)?.issue_type === "other");
  const notices = [...ruled.notices];
  if (open.length === 0) {
    return rulesBody(text, role, purpose, "rules", "live", "규칙 판정", llmConfig().model, confidentialityOnly);
  }
  const { map, sent } = maskedChunks(open);
  const accept = (textOut: string) => {
    try {
      return validateAiFindings(parseModelJson(textOut), open, map, role);
    } catch {
      return null;
    }
  };
  const groups = splitGroups(sent, groupCountFor(sent.length));
  const callGroup = (group: Chunk[]) => {
    const budget = Math.min(20_000, remaining() - 2500);
    if (signal.aborted || budget < 4000) return Promise.resolve({ ok: false as const, status: 504, kind: "timeout" as const });
    return generateReview(role, group, budget, signal, undefined, 16_384);
  };
  let results = await Promise.all(groups.map((group) => callGroup(group)));
  const retryAt = results.flatMap((result, index) => (!result.ok && result.kind === "http" && result.status >= 500 ? [index] : []));
  if (retryAt.length > 0 && remaining() > 12_000 && !signal.aborted) {
    const retried = await Promise.all(retryAt.map((index) => callGroup(groups[index] ?? [])));
    results = results.slice();
    retryAt.forEach((index, offset) => {
      const next = retried[offset];
      if (next) results[index] = next;
    });
  }
  const merged: Finding[] = [];
  for (const result of results) {
    if (!result.ok) continue;
    const validated = accept(result.text);
    if (!validated) continue;
    merged.push(...validated.findings);
  }
  const modelById = new Map(merged.map((finding) => [finding.clause_id, finding]));
  const findings = chunks.map((chunk) => {
    const rule = ruledById.get(chunk.id);
    if (rule && rule.issue_type !== "other") return rule;
    return modelById.get(chunk.id) ?? rule;
  }).filter((finding): finding is Finding => Boolean(finding));
  const usedModel = findings.some((finding) => finding.source === "ai");
  return pack(
    text,
    role,
    purpose,
    chunks,
    findings,
    usedModel ? "mixed" : "live",
    usedModel ? "일부 규칙 판정" : "규칙 판정",
    llmConfig().model,
    usedModel ? [...notices, "규칙 밖 조항만 초안입니다."] : notices,
    confidentialityOnly,
    null,
  );
}

export async function reviewDocument(input: {
  text: string;
  role: Role;
  purpose: Purpose;
  prepared: boolean;
  confidentialityOnly: boolean;
  aiMode?: AiMode;
  /** Admin tests only: collects the exact model input and output. */
  trace?: ReviewTrace;
  deadlineMs?: number;
}): Promise<ReviewBody> {
  const text = normalizeText(input.text);
  const config = llmConfig();
  const model = input.prepared || !config.live ? "mock" : config.model;
  const aiMode = input.aiMode ?? "gaps";
  const deadline = input.deadlineMs ?? REVIEW_DEADLINE_MS;
  const key = `${reviewKey(docHash(text), input.role, PROMPT_VERSION, model)}${input.confidentialityOnly ? ":clause" : ""}:${aiMode}${input.trace ? `:trace${Date.now()}` : ""}`;
  const existing = inflight.get(key);
  if (existing) {
    const winner = await Promise.race([
      existing.then((body) => ({ done: true as const, body })),
      sleep(REVIEW_DEADLINE_MS).then(() => ({ done: false as const })),
    ]);
    if (winner.done) return { ...winner.body, deduped: true, purpose: input.purpose };
    return fallbackBody(text, input.role, input.purpose, input.confidentialityOnly, "timeout");
  }
  const controller = new AbortController();
  const killer = setTimeout(() => controller.abort(), deadline);
  const job = (async () => {
    try {
      if (input.prepared) {
        return rulesBody(text, input.role, input.purpose, "prepared", "mock", "미리 만든 결과", "mock", input.confidentialityOnly);
      }
      if (!config.live) {
        return rulesBody(text, input.role, input.purpose, "rules", "mock", "규칙 판정", "mock", input.confidentialityOnly);
      }
      const work = aiMode === "enrich"
        ? enrichReview(text, input.role, input.purpose, input.confidentialityOnly, controller.signal, deadline, input.trace)
        : liveReview(text, input.role, input.purpose, input.confidentialityOnly, controller.signal);
      let timer: ReturnType<typeof setTimeout> | undefined;
      const late = new Promise<ReviewBody>((resolve) => {
        timer = setTimeout(() => resolve(fallbackBody(text, input.role, input.purpose, input.confidentialityOnly, "timeout")), deadline);
      });
      try {
        return await Promise.race([work, late]);
      } finally {
        clearTimeout(timer);
      }
    } catch {
      return fallbackBody(text, input.role, input.purpose, input.confidentialityOnly, "http");
    }
  })();
  inflight.set(key, job);
  try {
    return await job;
  } finally {
    clearTimeout(killer);
    inflight.delete(key);
  }
}
