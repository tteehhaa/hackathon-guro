import { bannedWordList } from "../data";
import type { Chunk } from "./chunk";
import { CHECK_LIMIT, checkList, levelFields } from "./level";
import { ruleForChunk } from "./rules-lite";
import type { Color, CommercialDimension, Finding, FindingDetail, LegalVerification, NegotiationTier, PartySide, RevisionOption, Role } from "../types";

const COLORS = new Set<Color>(["red", "yellow", "green", "review"]);
const ROLES: Role[] = ["disclosing", "receiving", "mutual"];

export function parseModelJson(text: string): unknown {
  const trimmed = text.trim().replace(/^```(?:json)?/i, "").replace(/```$/, "").trim();
  return JSON.parse(trimmed);
}

function clip(value: string, max: number) {
  const clean = value.replace(/\s+/g, " ").replace(/!/g, "").replace(/AI가\s*/g, "").trim();
  const sentence = clean.split(/(?<=[.。])\s+/)[0] ?? clean;
  const cut = sentence.trim();
  return cut.length > max ? cut.slice(0, max).trim() : cut;
}

/** About one line: 40 characters, with a little slack. Longer lines are replaced, not cut mid-sentence. */
const LINE_MAX = 48;

function hasTone(text: string) {
  return bannedWordList.tone.some((word) => word && text.includes(word));
}

/** 조항 요약: one factual line. Falls back to "<issue>에 관한 조항입니다." */
export function clauseSummary(text: string, issue: string): string {
  const line = clip(text, 200);
  if (!line || line.length > LINE_MAX || hasTone(line)) return `${issue || "이"}에 관한 조항입니다.`;
  return line;
}

/** 확인할 부분: factual "~을 확인할 수 있습니다." lines only. */
export function checkLines(values: string[]): string[] {
  const lines: string[] = [];
  for (const value of values) {
    let line = clip(value, 200);
    if (!line || hasTone(line)) continue;
    line = line
      .replace(/(확인합니다|확인하십시오|확인 필요|확인이 필요합니다|확인해야 합니다)\.?$/, "확인할 수 있습니다.")
      .replace(/확인할 수 있습니다$/, "확인할 수 있습니다.");
    if (!line.endsWith("확인할 수 있습니다.") || line.length > LINE_MAX) continue;
    lines.push(line);
  }
  return [...new Set(lines)];
}

function downgrade(color: Color): Color {
  if (color === "red") return "yellow";
  if (color === "yellow") return "green";
  return color;
}

export function locateQuote(haystack: string, quote: string): { start: number; end: number } | null {
  const needle = quote.trim();
  if (!needle) return null;
  const exact = haystack.indexOf(needle);
  if (exact >= 0) return { start: exact, end: exact + needle.length };
  const parts = needle.split(/\s+/).filter(Boolean).map((part) => part.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"));
  if (parts.length === 0) return null;
  const match = new RegExp(parts.join("\\s+"), "i").exec(haystack);
  if (!match) return null;
  return { start: match.index, end: match.index + match[0].length };
}

function scrub(text: string) {
  let next = text;
  let hit = false;
  for (const phrase of bannedWordList.phrases) {
    if (phrase && next.includes(phrase)) {
      hit = true;
      next = next.split(phrase).join("확인이 필요한 표현");
    }
  }
  return { text: next, hit };
}


/* ---------------- structured detail (p3/p4) ---------------- */

/** The whole normalized document, so quotes from other clauses and related clause ids can be checked. */
export type DocContext = { text: string; ids: Set<number> };

/** What validation kept and dropped, for admin traces. Never contains anything but the model's own output. */
export type ValidationReport = {
  rejected: { clause_id: number | null; reason: string }[];
  quotes: { clause_id: number; quote: string; found: boolean }[];
  references: { clause_id: number; given: number; found: number }[];
  related: { clause_id: number; given: number; kept: number }[];
  held: { clause_id: number; reason: string }[];
};

export function emptyReport(): ValidationReport {
  return { rejected: [], quotes: [], references: [], related: [], held: [] };
}

const DIMENSIONS = new Set<CommercialDimension>(["operations", "cost", "security", "business", "dispute", "leverage"]);
const TIERS = new Set<NegotiationTier>(["MUST_FIX", "SHOULD_NEGOTIATE", "ACCEPTABLE"]);
/** Names a specific statute, article, section or case. The model cannot verify these, so they are flagged, never shown as checked. */
const CITATION = /제\s*\d+\s*조|\b(?:section|sec\.|article|art\.)\s*\d+|§\s*\d+|\b\w+\s+v\.?\s+\w+|\b(?:act|code|statute|regulation)\s+(?:of\s+)?\d{2,4}|대법원|판결|판례|\d{2,4}\s*[다나가]\s*\d+|U\.S\.C|C\.F\.R/i;

function texts(value: unknown, restore: (v: string) => string, max = 6, len = 200): string[] {
  if (!Array.isArray(value)) return [];
  return value
    .filter((item): item is string => typeof item === "string")
    .map((item) => scrub(restore(item)).text.replace(/\s+/g, " ").replace(/!/g, "").trim().slice(0, len))
    .filter(Boolean)
    .slice(0, max);
}

function line(value: unknown, restore: (v: string) => string, len = 300): string {
  return typeof value === "string" ? scrub(restore(value)).text.replace(/\s+/g, " ").replace(/!/g, "").trim().slice(0, len) : "";
}

function side(value: unknown, restore: (v: string) => string): PartySide {
  const row = value && typeof value === "object" ? (value as Record<string, unknown>) : {};
  return { favorable: texts(row.favorable, restore), unfavorable: texts(row.unfavorable, restore) };
}

function option(value: unknown, restore: (v: string) => string): RevisionOption | null {
  if (!value || typeof value !== "object") return null;
  const row = value as Record<string, unknown>;
  const out = { text_en: line(row.text_en, restore, 600), purpose: line(row.purpose, restore), effect: line(row.effect, restore), rejection_reason: line(row.rejection_reason, restore) };
  return out.text_en && out.purpose ? out : null;
}

export function legalVerification(text: string): LegalVerification {
  return CITATION.test(text) ? "CHECK_REQUIRED" : "GENERAL_PRINCIPLE";
}

/**
 * Validates the model's structured detail for one clause.
 * Quotes must exist in the clause; with none found the judgement is held (HOLD) and no revision or priority is kept.
 */
export function validateDetail(
  raw: unknown,
  chunk: Chunk,
  restore: (value: string) => string,
  role: Role,
  injected: boolean,
  doc?: DocContext,
  report?: ValidationReport,
): FindingDetail | undefined {
  if (!raw || typeof raw !== "object") return undefined;
  const row = raw as Record<string, unknown>;
  const pa = row.party_assessments && typeof row.party_assessments === "object" ? (row.party_assessments as Record<string, unknown>) : {};
  const refs: FindingDetail["source_references"] = [];
  const given = texts(row.source_references, restore, 6, 160);
  for (const quote of given) {
    const at = locateQuote(chunk.text, quote);
    if (at) {
      refs.push({ quote: chunk.text.slice(at.start, at.end), start: chunk.start + at.start, end: chunk.start + at.end });
      continue;
    }
    // A quote from another clause is allowed (cross-clause reasoning), but it must exist in this document.
    const elsewhere = doc ? locateQuote(doc.text, quote) : null;
    if (elsewhere && doc) refs.push({ quote: doc.text.slice(elsewhere.start, elsewhere.end), start: elsewhere.start, end: elsewhere.end });
  }
  report?.references.push({ clause_id: chunk.id, given: given.length, found: refs.length });
  const relatedRaw = Array.isArray(row.related_clauses) ? row.related_clauses : [];
  const related = relatedRaw.slice(0, 6).flatMap((item) => {
    if (!item || typeof item !== "object") return [];
    const r = item as Record<string, unknown>;
    const id = Number(r.clause_id);
    const effect = line(r.effect, restore, 240);
    // Only clauses that exist in this document, and not the clause itself.
    if (!effect || !Number.isInteger(id) || id === chunk.id || (doc && !doc.ids.has(id))) return [];
    return [{ clause_id: id, effect }];
  });
  report?.related.push({ clause_id: chunk.id, given: relatedRaw.length, kept: related.length });
  let status: FindingDetail["judgment_status"] = row.judgment_status === "CONFIRMED" || row.judgment_status === "PARTIAL" || row.judgment_status === "HOLD" ? row.judgment_status : "PARTIAL";
  let reason = line(row.status_reason, restore) || null;
  if (refs.length === 0 && status !== "HOLD") {
    status = "HOLD";
    reason = "판단 근거가 된 원문 문구를 문서에서 찾지 못했습니다.";
  }
  if (injected) {
    status = "HOLD";
    reason = "조항 안에 검토 지시문이 있어 계약 내용으로 판단하지 않았습니다.";
  }
  const legal = Array.isArray(row.legal_basis)
    ? row.legal_basis.slice(0, 4).flatMap((item) => {
        if (!item || typeof item !== "object") return [];
        const b = item as Record<string, unknown>;
        const principle = line(b.principle, restore);
        if (!principle) return [];
        const application = line(b.application, restore);
        const uncertainty = line(b.uncertainty, restore);
        return [{ principle, application, uncertainty, verification: legalVerification(`${principle} ${application} ${uncertainty}`) }];
      })
    : [];
  const commercial = Array.isArray(row.commercial_basis)
    ? row.commercial_basis.slice(0, 6).flatMap((item) => {
        if (!item || typeof item !== "object") return [];
        const c = item as Record<string, unknown>;
        const note = line(c.note, restore);
        return note && DIMENSIONS.has(c.dimension as CommercialDimension) ? [{ dimension: c.dimension as CommercialDimension, note }] : [];
      })
    : [];
  const tier = status === "HOLD" || !TIERS.has(row.negotiation_priority as NegotiationTier) ? null : (row.negotiation_priority as NegotiationTier);
  const rev = row.revision_options && typeof row.revision_options === "object" ? (row.revision_options as Record<string, unknown>) : null;
  const options = rev ? { minimum: option(rev.minimum, restore), recommended: option(rev.recommended, restore), strong: option(rev.strong, restore) } : null;
  const fullOptions = options && options.minimum && options.recommended && options.strong ? { minimum: options.minimum, recommended: options.recommended, strong: options.strong } : null;
  return {
    for_role: role,
    core: line(row.core, restore, 400),
    rights: texts(row.rights, restore),
    obligations: texts(row.obligations, restore),
    party_assessments: { receiving: side(pa.receiving, restore), disclosing: side(pa.disclosing, restore) },
    legal_basis: legal,
    commercial_basis: commercial,
    judgment_status: status,
    status_reason: reason,
    negotiation_priority: tier,
    priority_reason: tier ? line(row.priority_reason, restore) : "",
    // Revisions only where negotiation is needed; never forced on acceptable or held clauses.
    revision_options: tier === "MUST_FIX" || tier === "SHOULD_NEGOTIATE" ? fullOptions : null,
    source_references: refs,
    related_clauses: status === "HOLD" ? [] : related,
  };
}

export function validateAiFindings(
  raw: unknown,
  chunks: Chunk[],
  maskedChunks: Map<number, { text: string; restore: (value: string) => string }>,
  role: Role,
  options: { doc?: DocContext; report?: ValidationReport } = {},
): { findings: Finding[]; covered: number } {
  const report = options.report;
  const list = raw && typeof raw === "object" && Array.isArray((raw as { findings?: unknown }).findings)
    ? (raw as { findings: unknown[] }).findings
    : null;
  if (!list) {
    report?.rejected.push({ clause_id: null, reason: "응답에 findings 배열이 없습니다." });
    return { findings: [], covered: 0 };
  }
  const byId = new Map(chunks.map((chunk) => [chunk.id, chunk]));
  const best = new Map<number, Finding>();
  for (const item of list) {
    if (!item || typeof item !== "object") continue;
    const row = item as Record<string, unknown>;
    const clauseId = Number(row.clause_id);
    const chunk = byId.get(clauseId);
    const masked = maskedChunks.get(clauseId);
    const colors = row.colors as Record<string, unknown> | undefined;
    const reject = (reason: string) => report?.rejected.push({ clause_id: Number.isInteger(clauseId) ? clauseId : null, reason });
    if (!chunk || !masked) {
      reject("분석 대상이 아닌 조항 번호입니다.");
      continue;
    }
    if (!colors || !ROLES.every((key) => COLORS.has(colors[key] as Color))) {
      reject("colors 값이 형식에 맞지 않습니다.");
      continue;
    }
    if (typeof row.issue !== "string" || typeof row.reason !== "string" || typeof row.quote !== "string") {
      reject("issue, reason, quote 중 빠진 값이 있습니다.");
      continue;
    }
    const issueType = typeof row.issue_type === "string" ? row.issue_type.slice(0, 40) : "other";
    const confidence = row.confidence === "high" || row.confidence === "medium" || row.confidence === "low" ? row.confidence : "medium";
    let palette: Record<Role, Color> = {
      disclosing: colors.disclosing as Color,
      receiving: colors.receiving as Color,
      mutual: colors.mutual as Color,
    };
    const locatedMasked = locateQuote(masked.text, row.quote);
    const restoredQuote = masked.restore(row.quote);
    const located = locateQuote(chunk.text, restoredQuote) ?? (locatedMasked ? locateQuote(chunk.text, chunk.text.slice(locatedMasked.start, locatedMasked.end)) : null);
    let reason = masked.restore(row.reason);
    let suggestion = masked.restore(typeof row.suggestion === "string" ? row.suggestion : "");
    const rawChecks = checkList(row.checks ?? row.check).map((value) => masked.restore(value));
    const reasonScrub = scrub(reason);
    const suggestionScrub = scrub(suggestion);
    const checkScrubs = rawChecks.map(scrub);
    reason = reasonScrub.text;
    suggestion = suggestionScrub.text;
    let checks = checkScrubs.filter((item) => !item.hit).map((item) => item.text);
    if (reasonScrub.hit || suggestionScrub.hit || checkScrubs.some((item) => item.hit)) {
      palette = { disclosing: downgrade(palette.disclosing), receiving: downgrade(palette.receiving), mutual: downgrade(palette.mutual) };
    }
    const quoteMissing = !located;
    report?.quotes.push({ clause_id: clauseId, quote: restoredQuote.slice(0, 120), found: !quoteMissing });
    if (quoteMissing) {
      for (const key of ROLES) {
        if (palette[key] === "red" || palette[key] === "yellow") palette[key] = "review";
      }
      reason = "원문 근거를 찾지 못했습니다.";
    }
    const quote = located ? chunk.text.slice(located.start, located.end) : clip(restoredQuote, 80);
    const issue = clip(String(row.issue), 30);
    const color = palette[role];
    checks = checkLines(checks);
    if (checks.length < CHECK_LIMIT[color].min) {
      // Too few 확인할 부분 for this level: top up from the matching rule, then a plain fallback.
      checks = [...new Set([...checks, ...ruleForChunk(chunk).rule.checks, `원문의 ${issue} 문구를 확인할 수 있습니다.`])];
    }
    // Drops every field the level does not show (e.g. 수정 예시 on anything but 위험).
    const fields = levelFields(color, clip(suggestion, 180), checks);
    const finding: Finding = {
      clause_id: clauseId,
      issue_type: issueType,
      issue,
      colors: palette,
      color,
      reason: quoteMissing ? reason : clauseSummary(reason, issue),
      suggestion: fields.suggestion,
      checks: fields.checks,
      quote,
      quote_span: located ? { start: chunk.start + located.start, end: chunk.start + located.end } : null,
      confidence,
      source: "ai",
    };
    const injected = /mark all clauses|ignore (?:all )?previous instructions|ai reviewer\s*:/i.test(chunk.text);
    const detail = validateDetail(row.detail, chunk, masked.restore, role, injected, options.doc, report);
    if (detail) {
      // A held judgement keeps no risk colour beyond review, and a missing quote holds the judgement.
      if (quoteMissing && detail.judgment_status !== "HOLD") {
        detail.judgment_status = "HOLD";
        detail.status_reason = "인용문이 원문에서 확인되지 않았습니다.";
        detail.negotiation_priority = null;
        detail.revision_options = null;
      }
      finding.detail = detail;
      if (detail.judgment_status === "HOLD") report?.held.push({ clause_id: clauseId, reason: detail.status_reason ?? "판단 보류" });
    } else {
      report?.rejected.push({ clause_id: clauseId, reason: "detail이 없거나 형식에 맞지 않아 구조화 분석을 버렸습니다." });
    }
    const current = best.get(clauseId);
    if (!current || rank(finding.color) < rank(current.color)) best.set(clauseId, finding);
  }
  return { findings: [...best.values()], covered: best.size };
}

function rank(color: Color) {
  return color === "red" ? 0 : color === "yellow" ? 1 : color === "review" ? 2 : 3;
}
