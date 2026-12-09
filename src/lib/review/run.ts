import { llmConfig } from "../config";
import { maskText } from "../privacy/mask";
import { chunkDocument, type Chunk } from "./chunk";
import { docHash, reviewKey } from "./fingerprint";
import { normalizeText } from "./normalize";
import { generateReview } from "./llm";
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
    chunks: chunks.map((chunk) => ({ id: chunk.id, number: chunk.number, heading: chunk.heading, start: chunk.start, end: chunk.end })),
    findings: sorted.map((finding) => ({ ...finding, color: finding.colors[role] })),
    summary: summarize(sorted, role),
    summaryByRole: {
      disclosing: summarize(sorted, "disclosing"),
      receiving: summarize(sorted, "receiving"),
      mutual: summarize(sorted, "mutual"),
    },
    notices,
    rulesVersion: RULES_VERSION,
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
) {
  const ruled = findingsFromRules(text, role, source, confidentialityOnly);
  return pack(text, role, purpose, ruled.chunks, ruled.findings, mode, modeLabel, model, [...ruled.notices, ...extraNotices], confidentialityOnly);
}

async function liveReview(text: string, role: Role, purpose: Purpose, confidentialityOnly: boolean): Promise<ReviewBody> {
  const chunks = selectChunks(text, confidentialityOnly);
  const { map, sent } = maskedChunks(chunks);
  const notices = [...findingsFromRules(text, role, "rules", confidentialityOnly).notices];
  const fill = (ai: Finding[], label: string, mode: ReviewBody["mode"]) => {
    const have = new Set(ai.map((finding) => finding.clause_id));
    const rules = findingsFromRules(text, role, "rules", confidentialityOnly).findings.filter((finding) => !have.has(finding.clause_id));
    const mixed = rules.length > 0;
    return pack(
      text,
      role,
      purpose,
      chunks,
      [...ai, ...rules],
      mixed ? "mixed" : mode,
      mixed ? "일부 규칙 판정" : label,
      llmConfig().model,
      mixed ? [...notices, "일부 조항은 규칙 판정으로 대체되었습니다"] : notices,
      confidentialityOnly,
    );
  };

  const first = await generateReview(role, sent, 35000);
  if (!first.ok && first.kind === "rate") {
    return rulesBody(text, role, purpose, "rules", "fallback", "규칙 판단 (AI 한도 초과)", llmConfig().model, confidentialityOnly, [
      "AI 사용량 한도로 규칙 판정으로 대체했습니다",
    ]);
  }
  const accept = (textOut: string) => {
    try {
      const validated = validateAiFindings(parseModelJson(textOut), chunks, map, role);
      return validated;
    } catch {
      return null;
    }
  };
  if (first.ok) {
    const validated = accept(first.text);
    if (validated && validated.covered >= chunks.length / 2) return fill(validated.findings, "AI 검토 — 사람 확인 전", "live");
  }

  const groups: Chunk[][] = [];
  for (let index = 0; index < sent.length; index += 10) groups.push(sent.slice(index, index + 10));
  const merged: Finding[] = [];
  let any = false;
  for (let index = 0; index < groups.length; index += 1) {
    if (index > 0) await sleep(500);
    const group = groups[index] ?? [];
    const result = await generateReview(role, group, 15000);
    if (!result.ok && result.kind === "rate") {
      return rulesBody(text, role, purpose, "rules", "fallback", "규칙 판단 (AI 한도 초과)", llmConfig().model, confidentialityOnly, [
        "AI 사용량 한도로 규칙 판정으로 대체했습니다",
      ]);
    }
    if (!result.ok) continue;
    const validated = accept(result.text);
    if (!validated || validated.findings.length === 0) continue;
    any = true;
    merged.push(...validated.findings);
  }
  if (!any) {
    return rulesBody(text, role, purpose, "rules", "fallback", "규칙 판단", llmConfig().model, confidentialityOnly, [
      "AI 응답 실패 — 규칙 판정으로 대체",
    ]);
  }
  return fill(merged, "AI 검토 — 사람 확인 전", "live");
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
    const body = await existing;
    return { ...body, deduped: true, purpose: input.purpose };
  }
  const job = (async () => {
    if (input.prepared) {
      return rulesBody(text, input.role, input.purpose, "prepared", "mock", "미리 만든 결과", "mock", input.confidentialityOnly);
    }
    if (!config.live) {
      return rulesBody(text, input.role, input.purpose, "rules", "mock", "규칙 판정", "mock", input.confidentialityOnly);
    }
    return liveReview(text, input.role, input.purpose, input.confidentialityOnly);
  })();
  inflight.set(key, job);
  try {
    return await job;
  } finally {
    inflight.delete(key);
  }
}
