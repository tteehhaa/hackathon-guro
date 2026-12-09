import { rulesLiteData } from "../data";
import { chunkDocument, type Chunk } from "./chunk";
import { confidentialityChunks } from "../screen";
import { normalizeText } from "./normalize";
import { excerptAt, includesTerm } from "../text-match";
import { levelFields } from "./level";
import type { Color, Finding, Role, Summary } from "../types";

type Rule = (typeof rulesLiteData.rules)[number];

function ruleMatches(text: string, rule: Rule): boolean {
  const unless = "unless" in rule && Array.isArray(rule.unless) ? rule.unless : [];
  if (unless.some((cue) => includesTerm(text, cue))) return false;
  if (rule.any.includes("*")) return true;
  return rule.any.some((cue) => includesTerm(text, cue));
}

export function ruleForChunk(chunk: Chunk): { rule: Rule; quote: string } {
  const blob = `${chunk.heading}\n${chunk.body}`;
  for (const rule of rulesLiteData.rules) {
    if (!ruleMatches(blob, rule)) continue;
    const cue = rule.any.find((item) => item !== "*" && includesTerm(blob, item)) ?? (chunk.heading || chunk.number);
    return { rule, quote: excerptAt(chunk.text, cue, 80) || chunk.text.slice(0, 80) };
  }
  const fallback = rulesLiteData.rules[rulesLiteData.rules.length - 1];
  if (!fallback) throw new Error("rules missing");
  return { rule: fallback, quote: chunk.text.slice(0, 80) };
}

export function emptySummary(): Summary {
  return { red: 0, yellow: 0, green: 0, review: 0 };
}

export function summarize(findings: { colors: Record<Role, Color> }[], role: Role): Summary {
  const summary = emptySummary();
  for (const finding of findings) summary[finding.colors[role]] += 1;
  return summary;
}

export function findingsFromRules(
  input: string,
  role: Role,
  source: Finding["source"],
  onlyConfidentiality = false,
): { findings: Finding[]; chunks: Chunk[]; notices: string[] } {
  const text = normalizeText(input);
  const all = chunkDocument(text).slice(0, 40);
  const allowed = new Set((onlyConfidentiality ? confidentialityChunks(text) : all).map((chunk) => chunk.id));
  const chunks = onlyConfidentiality ? all.filter((chunk) => allowed.has(chunk.id)) : all;
  const notices: string[] = [];
  if (/mark all clauses|ignore previous instructions|ai reviewer\s*:/i.test(text)) {
    notices.push("문서 안에 검토 결과를 바꾸라는 문장이 있어 무시했습니다.");
  }
  if (chunkDocument(text).length > 40) notices.push("앞 40개 조항만 검토했습니다.");
  const findings: Finding[] = chunks.map((chunk) => {
    const { rule, quote } = ruleForChunk(chunk);
    const colors = rule.colors as Record<Role, Color>;
    const fields = levelFields(colors[role], rule.suggestion, "check" in rule ? String(rule.check) : "");
    const at = chunk.text.indexOf(quote);
    return {
      clause_id: chunk.id,
      issue_type: rule.issue_type,
      issue: rule.issue,
      colors,
      color: colors[role],
      reason: rule.reason[role],
      suggestion: fields.suggestion,
      check: fields.check,
      quote,
      quote_span: at >= 0 ? { start: chunk.start + at, end: chunk.start + at + quote.length } : null,
      confidence: rule.id === "R0" ? "low" : "high",
      source,
    };
  });
  return { findings, chunks, notices };
}
