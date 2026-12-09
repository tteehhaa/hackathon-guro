import { bannedWordList } from "../data";
import type { Chunk } from "./chunk";
import { levelFields } from "./level";
import type { Color, Finding, Role } from "../types";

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

export function validateAiFindings(
  raw: unknown,
  chunks: Chunk[],
  maskedChunks: Map<number, { text: string; restore: (value: string) => string }>,
  role: Role,
): { findings: Finding[]; covered: number } {
  const list = raw && typeof raw === "object" && Array.isArray((raw as { findings?: unknown }).findings)
    ? (raw as { findings: unknown[] }).findings
    : null;
  if (!list) return { findings: [], covered: 0 };
  const byId = new Map(chunks.map((chunk) => [chunk.id, chunk]));
  const best = new Map<number, Finding>();
  for (const item of list) {
    if (!item || typeof item !== "object") continue;
    const row = item as Record<string, unknown>;
    const clauseId = Number(row.clause_id);
    const chunk = byId.get(clauseId);
    const masked = maskedChunks.get(clauseId);
    const colors = row.colors as Record<string, unknown> | undefined;
    if (!chunk || !masked || !colors) continue;
    if (!ROLES.every((key) => COLORS.has(colors[key] as Color))) continue;
    if (typeof row.issue !== "string" || typeof row.reason !== "string" || typeof row.quote !== "string") continue;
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
    let check = masked.restore(typeof row.check === "string" ? row.check : "");
    const reasonScrub = scrub(reason);
    const suggestionScrub = scrub(suggestion);
    const checkScrub = scrub(check);
    reason = reasonScrub.text;
    suggestion = suggestionScrub.text;
    check = checkScrub.text;
    if (reasonScrub.hit || suggestionScrub.hit || checkScrub.hit) {
      palette = { disclosing: downgrade(palette.disclosing), receiving: downgrade(palette.receiving), mutual: downgrade(palette.mutual) };
    }
    const quoteMissing = !located;
    if (quoteMissing) {
      for (const key of ROLES) {
        if (palette[key] === "red" || palette[key] === "yellow") palette[key] = "review";
      }
      reason = "원문 근거를 찾지 못했습니다.";
    }
    const quote = located ? chunk.text.slice(located.start, located.end) : clip(restoredQuote, 80);
    const fields = levelFields(palette[role], clip(suggestion, 180), clip(check, 80));
    const finding: Finding = {
      clause_id: clauseId,
      issue_type: issueType,
      issue: clip(String(row.issue), 30),
      colors: palette,
      color: palette[role],
      reason: clip(reason, 40),
      suggestion: fields.suggestion,
      check: fields.check,
      quote,
      quote_span: located ? { start: chunk.start + located.start, end: chunk.start + located.end } : null,
      confidence,
      source: "ai",
    };
    const current = best.get(clauseId);
    if (!current || rank(finding.color) < rank(current.color)) best.set(clauseId, finding);
  }
  return { findings: [...best.values()], covered: best.size };
}

function rank(color: Color) {
  return color === "red" ? 0 : color === "yellow" ? 1 : color === "review" ? 2 : 3;
}
