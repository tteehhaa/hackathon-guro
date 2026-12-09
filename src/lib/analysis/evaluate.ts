/**
 * Accuracy evaluation against reference results (intended: lawyer-written gold labels for 50–100 NDAs).
 * Metrics that need human judgement (legal basis accuracy, revision suitability) are read from
 * human scores when present and reported as null ("not measured") otherwise.
 * A target such as 90 points is a development goal, not a verified accuracy.
 */
import type { AnalysisV2, CrossType, RiskLevel } from "./schema";

export type GoldDocument = {
  document: string;
  reviewing_party: AnalysisV2["review_context"]["reviewing_party"];
  /** clause_ref matches the start of the analysed clause title, e.g. "Article 3". */
  clauses: { clause_ref: string; risk: RiskLevel | "DEFERRED" }[];
  cross: CrossType[];
  /** 0–1 human scores, optional. */
  human_scores?: { legal_basis?: number; revisions?: number };
};

export type EvalMetrics = {
  documents: number;
  risk_detection_rate: number | null;
  risk_miss_rate: number | null;
  false_positive_rate: number | null;
  cross_detection_rate: number | null;
  deferral_appropriateness: number | null;
  legal_basis_accuracy: number | null;
  revision_suitability: number | null;
  consistency: number | null;
};

const ratio = (a: number, b: number) => (b === 0 ? null : Math.round((a / b) * 1000) / 1000);
const mean = (xs: number[]) => (xs.length ? Math.round((xs.reduce((s, x) => s + x, 0) / xs.length) * 1000) / 1000 : null);

function find(analysis: AnalysisV2, ref: string) {
  return analysis.clauses.find((c) => c.title.toLowerCase().startsWith(ref.toLowerCase()));
}

/** `repeats` holds a second run per document to measure consistency (same input → same result). */
export function evaluate(pairs: { gold: GoldDocument; analysis: AnalysisV2; repeat?: AnalysisV2 }[]): EvalMetrics {
  let goldHigh = 0, hit = 0, predHigh = 0, falsePos = 0, goldCross = 0, crossHit = 0, deferTotal = 0, deferOk = 0, repeats = 0, same = 0;
  const legal: number[] = [];
  const revisions: number[] = [];
  for (const { gold, analysis, repeat } of pairs) {
    for (const g of gold.clauses) {
      const c = find(analysis, g.clause_ref);
      if (g.risk === "HIGH") {
        goldHigh += 1;
        if (c?.risk_level === "HIGH") hit += 1;
      }
      if (c?.risk_level === "HIGH") {
        predHigh += 1;
        if (g.risk !== "HIGH") falsePos += 1;
      }
      const deferred = c ? c.review_status === "DEFERRED" || c.review_status === "UNANALYZABLE" : false;
      if (g.risk === "DEFERRED" || deferred) {
        deferTotal += 1;
        if ((g.risk === "DEFERRED") === deferred) deferOk += 1;
      }
    }
    const types = new Set(analysis.cross_clause_findings.map((f) => f.type));
    goldCross += gold.cross.length;
    crossHit += gold.cross.filter((t) => types.has(t)).length;
    if (gold.human_scores?.legal_basis !== undefined) legal.push(gold.human_scores.legal_basis);
    if (gold.human_scores?.revisions !== undefined) revisions.push(gold.human_scores.revisions);
    if (repeat) {
      repeats += 1;
      const strip = (a: AnalysisV2) => JSON.stringify({ ...a, analysis_id: "", analysis_version: 0, audit: { ...a.audit, created_at: "", completed_at: "" } });
      if (strip(repeat) === strip(analysis)) same += 1;
    }
  }
  return {
    documents: pairs.length,
    risk_detection_rate: ratio(hit, goldHigh),
    risk_miss_rate: goldHigh === 0 ? null : ratio(goldHigh - hit, goldHigh),
    false_positive_rate: ratio(falsePos, predHigh),
    cross_detection_rate: ratio(crossHit, goldCross),
    deferral_appropriateness: ratio(deferOk, deferTotal),
    legal_basis_accuracy: mean(legal),
    revision_suitability: mean(revisions),
    consistency: ratio(same, repeats),
  };
}

/** Per-metric change between two engine versions (positive = higher value in `next`). */
export function compareMetrics(prev: EvalMetrics, next: EvalMetrics) {
  const out: Record<string, number | null> = {};
  for (const key of Object.keys(next) as (keyof EvalMetrics)[]) {
    const a = prev[key];
    const b = next[key];
    out[key] = a === null || b === null ? null : Math.round((b - a) * 1000) / 1000;
  }
  return out;
}
