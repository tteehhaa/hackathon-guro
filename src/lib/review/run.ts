import { llmConfig } from "../config";
import { maskText } from "../privacy/mask";
import { chunkDocument, type Chunk } from "./chunk";
import { docHash, reviewKey } from "./fingerprint";
import { normalizeText } from "./normalize";
import { generateReview } from "./llm";
import { REVIEW_DEADLINE_MS, groupCountFor, splitGroups } from "./budget";
import { findingsFromRules, summarize } from "./rules-lite";
import { confidentialityChunks } from "../screen";
import { parseModelJson, validateAiFindings } from "./validate";
import {
  AI_NOTICE,
  DISCLAIMER,
  MAX_CHUNKS,
  PROMPT_VERSION,
  RULES_VERSION,
  type Finding,
  type Purpose,
  type ReviewBody,
  type Role,
} from "../types";

const inflight = new Map<string, Promise<ReviewBody>>();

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
  const sorted = [...findings].sort((a, b) => a.clause_id - b.clause_id || a.issue_type.localeCompare(b.issue_type));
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
    return generateReview(role, group, budget, signal);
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
}): Promise<ReviewBody> {
  const text = normalizeText(input.text);
  const config = llmConfig();
  const model = input.prepared || !config.live ? "mock" : config.model;
  const key = `${reviewKey(docHash(text), input.role, PROMPT_VERSION, model)}${input.confidentialityOnly ? ":clause" : ""}`;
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
  const killer = setTimeout(() => controller.abort(), REVIEW_DEADLINE_MS);
  const job = (async () => {
    try {
      if (input.prepared) {
        return rulesBody(text, input.role, input.purpose, "prepared", "mock", "미리 만든 결과", "mock", input.confidentialityOnly);
      }
      if (!config.live) {
        return rulesBody(text, input.role, input.purpose, "rules", "mock", "규칙 판정", "mock", input.confidentialityOnly);
      }
      return await Promise.race([
        liveReview(text, input.role, input.purpose, input.confidentialityOnly, controller.signal),
        sleep(REVIEW_DEADLINE_MS).then(() => fallbackBody(text, input.role, input.purpose, input.confidentialityOnly, "timeout")),
      ]);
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
