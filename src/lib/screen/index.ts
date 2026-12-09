import { chunkDocument, type Chunk } from "../review/chunk";
import { docHash } from "../review/fingerprint";
import { normalizeText } from "../review/normalize";
import { excerptAt, firstHit, includesTerm, stripExamples } from "../text-match";
import { screenChecklist, screenCores, screenDecisive, screenFeatures, screenGuards } from "../data";
import { DISCLAIMER, RULES_VERSION, type Role, type ScreenReport } from "../types";

type CoreHit = { id: string; name: string; clause: string; quote: string; score: number };

const CONF_IDS = new Set(screenGuards.confidentialityCoreIds);

function chunkCores(chunk: Chunk): CoreHit[] {
  const hits: CoreHit[] = [];
  const blob = `${chunk.heading}\n${stripExamples(chunk.body)}`;
  for (const core of screenCores.clauses) {
    const headingHit = firstHit(chunk.heading, core.heading);
    const phraseHit = firstHit(blob, core.phrases);
    const cue = headingHit ?? phraseHit;
    if (!cue) continue;
    hits.push({
      id: core.id,
      name: core.name,
      clause: chunk.number,
      quote: excerptAt(chunk.text, cue),
      score: core.score,
    });
  }
  return hits;
}

function isDefinition(chunk: Chunk, hits: CoreHit[]): boolean {
  return hits.some((hit) => hit.id === screenGuards.definitionCoreId);
}

type SignalHit = ScreenReport["decisiveSignals"][number];

function matchSignals(chunks: { chunk: Chunk; hits: CoreHit[] }[]): SignalHit[] {
  const found: SignalHit[] = [];
  const seen = new Set<string>();
  for (const { chunk, hits } of chunks) {
    if (isDefinition(chunk, hits)) continue;
    const blob = `${chunk.heading}\n${stripExamples(chunk.body)}`;
    for (const group of screenDecisive.types) {
      for (const signal of group.signals) {
        if (seen.has(signal.id)) continue;
        if (signal.id === "warranty" && /no warranty|without warranty/i.test(blob) && !/warrants that/i.test(blob)) {
          continue;
        }
        const headingHit = firstHit(chunk.heading, signal.heading);
        const phraseHit = firstHit(blob, signal.phrases);
        const cue = headingHit ?? phraseHit;
        if (!cue) continue;
        if (screenGuards.notDecisivePhrases.some((phrase) => phrase.toLowerCase() === cue.toLowerCase())) continue;
        seen.add(signal.id);
        found.push({
          type: group.type,
          signal: signal.id,
          clause: chunk.number,
          heading: chunk.heading,
          cue: excerptAt(chunk.text, cue, 60),
          penalty: signal.penalty,
        });
      }
    }
  }
  return found;
}

function partyStructure(text: string): ScreenReport["partyStructure"] {
  const mutual = /\bmutual\b|쌍방|상호\s*비밀/.test(text);
  const swap = /one party\s*\(\s*the\s*["“”']?disclosing party/i.test(text);
  const fixed =
    /the\s+["“”']disclosing party["“”']/i.test(text) && /the\s+["“”']receiving party["“”']/i.test(text);
  if (mutual || swap) return "mutual";
  if (fixed) return "unilateral";
  return "unknown";
}

function estimatedRole(structure: ScreenReport["partyStructure"]): { value: Role; needsConfirm: boolean } {
  if (structure === "mutual") return { value: "mutual", needsConfirm: false };
  return { value: "receiving", needsConfirm: true };
}

function docPurpose(text: string): ScreenReport["docPurpose"] {
  const table: { id: ScreenReport["docPurpose"]; re: RegExp }[] = [
    { id: "investment", re: /\b(investment|investor|financing)\b|투자/gi },
    { id: "mna", re: /\b(acquisition|merger|transaction)\b|인수|합병/gi },
    { id: "collaboration", re: /\b(collaboration|partnership|distribution)\b|\bjoint\b|협업|대리점/gi },
    { id: "hiring", re: /\b(employment|candidate|interview)\b|채용/gi },
  ];
  let best: ScreenReport["docPurpose"] = "unknown";
  let bestN = 0;
  for (const row of table) {
    const n = text.match(row.re)?.length ?? 0;
    if (n > bestN) {
      bestN = n;
      best = row.id;
    }
  }
  return best;
}

function governingLaw(text: string): string | null {
  const en = text.match(/governed by the laws of\s+([^.,;\n]+)/i);
  if (en?.[1]) return en[1].trim();
  const ko = text.match(/([가-힣A-Za-z ]{2,40}법)에 따른다/);
  return ko?.[1]?.trim() ?? null;
}

function termOf(text: string): string | null {
  if (/in perpetuity|indefinitely|without time limit/i.test(text)) return "in perpetuity";
  const survive = text.match(
    /surviv\w*[^.\n]{0,80}?((?:one|two|three|four|five|six|seven|eight|nine|ten|\d+)\s*\(\d+\)\s*years|\d+\s*years)/i,
  );
  if (survive?.[1]) return survive[1];
  const years = text.match(/((?:one|two|three|four|five|\d+)\s*\(\d+\)\s*years|\d+\s*years)/i);
  if (years?.[1]) return years[1];
  const ko = text.match(/(\d+\s*년)/);
  return ko?.[1] ?? null;
}

function languageOf(text: string): "en" | "ko" {
  const hangul = text.match(/[가-힣]/g)?.length ?? 0;
  const letters = text.match(/[A-Za-z가-힣]/g)?.length ?? 1;
  return hangul / letters >= 0.3 ? "ko" : "en";
}

function ndaTitle(text: string): boolean {
  if (screenFeatures.titlePatterns.some((pattern) => text.toLowerCase().includes(pattern.toLowerCase()))) return true;
  return /\bnda\b/i.test(text);
}

function confidenceOf(
  score: number,
  verdict: ScreenReport["isNda"]["verdict"],
  decidedBy: ScreenReport["isNda"]["decidedBy"],
  length: number,
): ScreenReport["isNda"]["confidence"] {
  if (decidedBy === "hard_rule" || decidedBy === "coexist_rule") return "high";
  const dist =
    verdict === "nda"
      ? score - screenFeatures.thresholds.nda
      : verdict === "not_nda"
        ? screenFeatures.thresholds.ambiguous - score
        : Math.min(Math.abs(score - screenFeatures.thresholds.nda), Math.abs(score - screenFeatures.thresholds.ambiguous));
  if (dist >= 20 && length >= 1000) return "high";
  if (dist < 10) return "low";
  return "medium";
}

export function chunksWithCores(text: string): { chunk: Chunk; hits: CoreHit[] }[] {
  return chunkDocument(text).map((chunk) => ({ chunk, hits: chunkCores(chunk) }));
}

export function confidentialityChunks(text: string): Chunk[] {
  return chunksWithCores(text)
    .filter(({ hits }) => hits.some((hit) => CONF_IDS.has(hit.id)))
    .map(({ chunk }) => chunk);
}

export function screenDocument(input: string): ScreenReport {
  const text = normalizeText(input);
  const packed = chunksWithCores(text);
  const byId = new Map<string, CoreHit>();
  for (const { hits } of packed) {
    for (const hit of hits) {
      if (!byId.has(hit.id)) byId.set(hit.id, hit);
    }
  }
  const items = screenCores.clauses.map((core) => {
    const hit = byId.get(core.id);
    return {
      id: core.id,
      name: core.name,
      found: Boolean(hit),
      clause: hit?.clause ?? null,
      quote: hit?.quote ?? null,
    };
  });
  const coreScore = screenCores.clauses.reduce((sum, core) => sum + (byId.has(core.id) ? core.score : 0), 0);
  const title = ndaTitle(text);
  const parties = screenFeatures.partyTerms.some((term) => includesTerm(text, term));
  const signals = matchSignals(packed);
  const penalty = signals.reduce((sum, signal) => sum + signal.penalty, 0);
  const score = Math.max(0, Math.min(100, (title ? screenFeatures.titleScore : 0) + coreScore + (parties ? screenFeatures.partyScore : 0) + penalty));

  const counts = new Map<string, number>();
  for (const signal of signals) counts.set(signal.type, (counts.get(signal.type) ?? 0) + 1);
  let hardType: string | null = null;
  let hardCount = 0;
  if (!title) {
    for (const [type, count] of counts) {
      if (count >= screenDecisive.hardRuleMin && count > hardCount) {
        hardType = type;
        hardCount = count;
      }
    }
  }
  const coreFound = items.filter((item) => item.found).length;
  const coexist = signals.length > 0 && coreFound >= 3;
  let verdict: ScreenReport["isNda"]["verdict"];
  let decidedBy: ScreenReport["isNda"]["decidedBy"];
  let confidentialityClauseOnly = false;
  let contractType: string | null = hardType;

  if (hardType) {
    verdict = "not_nda";
    decidedBy = "hard_rule";
    confidentialityClauseOnly = coreFound >= 3;
  } else if (coexist && !title) {
    verdict = "not_nda";
    decidedBy = "coexist_rule";
    confidentialityClauseOnly = true;
    contractType = [...counts.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] ?? null;
  } else if (score >= screenFeatures.thresholds.nda) {
    verdict = "nda";
    decidedBy = "score";
  } else if (score >= screenFeatures.thresholds.ambiguous) {
    verdict = "ambiguous";
    decidedBy = "score";
  } else {
    verdict = "not_nda";
    decidedBy = "score";
    confidentialityClauseOnly = byId.has("C1") || byId.has("C2");
    contractType = contractType ?? ([...counts.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] ?? null);
  }

  const typeMeta = screenDecisive.types.find((group) => group.type === contractType);
  const structure = partyStructure(text);
  const missing = screenChecklist.items
    .filter((item) => !byId.has(item.coreId))
    .map((item) => ({ item: item.id, label: item.label }));
  const actions: string[] = [];
  if (verdict === "nda") actions.push("proceed");
  else if (verdict === "ambiguous") actions.push("proceed_as_nda");
  else {
    if (confidentialityClauseOnly) actions.push("review_confidentiality_only");
    actions.push("stop");
  }

  const evidence: ScreenReport["evidence"] = [];
  if (title) {
    const line = text.split("\n").find((row) => ndaTitle(row)) ?? "NDA";
    evidence.push({ kind: "title", clause: null, quote: line.replace(/^#+\s*/, "").slice(0, 80) });
  }
  for (const item of items) {
    if (item.found && item.quote) evidence.push({ kind: "core", clause: item.clause, quote: item.quote });
  }
  for (const signal of signals) evidence.push({ kind: "decisive", clause: signal.clause, quote: signal.cue });

  return {
    label: "규칙 기반 1차 판단",
    disclaimer: DISCLAIMER,
    docHash: docHash(text),
    rulesVersion: RULES_VERSION,
    isNda: {
      verdict,
      score,
      confidence: confidenceOf(score, verdict, decidedBy, text.length),
      decidedBy,
    },
    ndaTitle: title,
    coreClauses: { found: coreFound, total: screenCores.clauses.length, items },
    decisiveSignals: signals,
    contractTypeGuess: {
      type: verdict === "nda" ? null : contractType,
      label: verdict === "nda" ? null : (typeMeta?.label ?? (contractType ? null : "계약 유형을 판단하지 못했어요")),
    },
    partyStructure: structure,
    estimatedRole: estimatedRole(structure),
    docPurpose: docPurpose(text),
    language: languageOf(text),
    governingLaw: governingLaw(text),
    term: termOf(text),
    clauseCount: packed.length,
    missing,
    confidentialityClauseOnly,
    evidence,
    actions,
    optionalAiUsed: false,
  };
}
