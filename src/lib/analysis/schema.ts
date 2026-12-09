/**
 * NDA Brief 2.0 analysis schema.
 * Types, fixed enums, a JSON Schema description, and a dependency-free validator
 * (no new npm packages: the validator is hand-written and mirrors the JSON Schema).
 */

export const SCHEMA_VERSION = "s2.0";
export const ENGINE_RULESET_VERSION = "v2-r1";

export const REVIEWING_PARTIES = ["RECEIVING_PARTY", "DISCLOSING_PARTY", "MUTUAL"] as const;
export const SERVICE_MODES = ["SAAS", "LAWYER_REVIEW", "B2B"] as const;
export const PARTY_POSITIONS = ["FAVORABLE", "NEUTRAL", "SOMEWHAT_UNFAVORABLE", "UNFAVORABLE", "UNDETERMINED"] as const;
export const RISK_LEVELS = ["HIGH", "MEDIUM", "LOW"] as const;
export const PRIORITIES = ["P0", "P1", "P2", "P3"] as const;
export const REVIEW_STATUSES = ["CONFIRMED", "REVIEW_REQUIRED", "DEFERRED", "UNANALYZABLE"] as const;
export const DEFERRAL_REASONS = [
  "GOVERNING_LAW_UNKNOWN",
  "CONTRACT_INCOMPLETE",
  "DEFINITION_MISSING",
  "INSUFFICIENT_FACTS",
  "EXTERNAL_LAW_CHECK_REQUIRED",
  "TEXT_EXTRACTION_ERROR",
  "LEGAL_EXPERT_REQUIRED",
  "NO_RULE_MATCHED",
] as const;
export const CONFIDENCE = ["HIGH", "MEDIUM", "LOW"] as const;
export const CROSS_TYPES = [
  "CONFLICT",
  "DUPLICATE_DIFFERENT_TERMS",
  "LIMITS_OTHER_CLAUSE",
  "DEFINITION_MISMATCH",
  "RIGHTS_OBLIGATIONS_ASYMMETRY",
  "LIABILITY_IMBALANCE",
  "TERM_INCONSISTENCY",
  "EXCEPTION_OVERRIDES",
  "CUMULATIVE_REMEDIES",
  "TERMINATION_RETURN_MISMATCH",
  "COMPOUNDED_EXPOSURE",
] as const;
/** Clause relations are either conflicts (two clauses pull against each other) or cumulative risk (burdens stack up). Missing clauses are kept apart in missing_provisions. */
export const CROSS_CATEGORIES = ["CONFLICT", "CUMULATIVE_RISK"] as const;
export const CATEGORY_OF: Record<(typeof CROSS_TYPES)[number], (typeof CROSS_CATEGORIES)[number]> = {
  CONFLICT: "CONFLICT",
  DUPLICATE_DIFFERENT_TERMS: "CONFLICT",
  LIMITS_OTHER_CLAUSE: "CONFLICT",
  DEFINITION_MISMATCH: "CONFLICT",
  TERM_INCONSISTENCY: "CONFLICT",
  EXCEPTION_OVERRIDES: "CONFLICT",
  TERMINATION_RETURN_MISMATCH: "CONFLICT",
  RIGHTS_OBLIGATIONS_ASYMMETRY: "CUMULATIVE_RISK",
  LIABILITY_IMBALANCE: "CUMULATIVE_RISK",
  CUMULATIVE_REMEDIES: "CUMULATIVE_RISK",
  COMPOUNDED_EXPOSURE: "CUMULATIVE_RISK",
};
export const JUDGMENT_STATUSES = ["CONFIRMED", "PARTIAL", "HOLD"] as const;
export const NEGOTIATION_TIERS = ["MUST_FIX", "SHOULD_NEGOTIATE", "ACCEPTABLE"] as const;
export const JOB_STATUSES = ["QUEUED", "RUNNING", "COMPLETED", "FAILED", "RETRY_PENDING"] as const;

export type ReviewingParty = (typeof REVIEWING_PARTIES)[number];
export type ServiceMode = (typeof SERVICE_MODES)[number];
export type PartyPosition = (typeof PARTY_POSITIONS)[number];
export type RiskLevel = (typeof RISK_LEVELS)[number];
export type Priority = (typeof PRIORITIES)[number];
export type ReviewStatus = (typeof REVIEW_STATUSES)[number];
export type DeferralReason = (typeof DEFERRAL_REASONS)[number];
export type Confidence = (typeof CONFIDENCE)[number];
export type CrossType = (typeof CROSS_TYPES)[number];
export type CrossCategory = (typeof CROSS_CATEGORIES)[number];
export type JobStatus = (typeof JOB_STATUSES)[number];
export type JudgmentStatus = (typeof JUDGMENT_STATUSES)[number];
export type NegotiationTier = (typeof NEGOTIATION_TIERS)[number];

/** A basis item. `kind` separates legal from commercial reasoning; `source` is null unless a real, checked source exists. */
export type Basis = {
  statement: string;
  confidence: Confidence;
  /** Only filled when a real source was checked: document, article, URL or identifier, and as-of date. */
  source: { document: string; article: string | null; locator: string | null; as_of: string } | null;
  /** True when this is general drafting practice, not a statute or case. */
  general_principle: boolean;
  /** Legal basis only: how the principle applies to this clause, and what stays uncertain. */
  application?: string;
  uncertainty?: string;
  /** GENERAL_PRINCIPLE, CHECK_REQUIRED (names an unverified statute or case) or SOURCED. */
  verification?: "GENERAL_PRINCIPLE" | "CHECK_REQUIRED" | "SOURCED";
  /** Commercial basis only. */
  dimension?: "operations" | "cost" | "security" | "business" | "dispute" | "leverage";
};

export type Revision = {
  text_en: string;
  reason: string;
  change_from_original: string;
  protects: string;
  negotiation_burden: "LOW" | "MEDIUM" | "HIGH";
  purpose: string;
  effect: string;
  /** Why the counterparty may refuse. An estimate. */
  rejection_reason: string;
  /** Always true: drafts are not validated final legal wording. */
  not_final_legal_text: true;
};

export type ClauseAnalysis = {
  clause_id: string;
  title: string;
  /** Null in persisted copies: the original text is not stored (no-store). */
  source_text: string | null;
  position: { page: number | null; start_offset: number | null; end_offset: number | null };
  meaning: string;
  issue_type: string;
  obligations: string[];
  rights: string[];
  restrictions: string[];
  exceptions: string[];
  party_assessment: { receiving_party: PartyPosition; disclosing_party: PartyPosition; both_unfavorable: boolean; customary: boolean };
  client_view: { favorable: string[]; unfavorable: string[] };
  risk_level: RiskLevel | null;
  negotiation_priority: Priority | null;
  review_status: ReviewStatus;
  /**
   * How far the source evidence for this judgement was confirmed in the document.
   * CONFIRMED = the quoted evidence exists and supports the reading; PARTIAL = only partly; HOLD = withheld.
   * It is never a legal conclusion: see legal_review.
   */
  judgment_status: JudgmentStatus;
  /** Always NOT_REVIEWED until a person (lawyer / in-house counsel) reviews it. A confirmed judgement is not a legal opinion. */
  legal_review: "NOT_REVIEWED" | "REVIEWED";
  status_reason: string | null;
  /** Negotiation need, separate from risk level and from legality. */
  negotiation_tier: NegotiationTier | null;
  priority_reason: string;
  /** Favorable / unfavorable points per party, each with its reason. */
  party_views: { receiving: { favorable: string[]; unfavorable: string[] }; disclosing: { favorable: string[]; unfavorable: string[] } };
  /** How clearly the text supports this reading (wording match). Not a measure of legal validity. */
  confidence: Confidence;
  source_references: { quote: string; start: number | null; end: number | null }[];
  /** Effects other clauses have on this one, per party. changes_risk marks interactions that changed the risk level. */
  interactions: { with_clause_ids: string[]; effect: string; for_party: ReviewingParty | "BOTH"; changes_risk: boolean; source: "rules" | "ai" }[];
  deferral_reasons: DeferralReason[];
  legal_basis: Basis[];
  commercial_basis: Basis[];
  operational_impact: string | null;
  reasoning: string[];
  recommendations: { minimum: Revision | null; recommended: Revision | null; strong_protection: Revision | null };
  missing_information: string[];
  /** Who produced the clause judgement: rules engine, model, or prepared sample. */
  generated_by: "rules" | "ai" | "prepared" | "rules+ai";
};

export type CrossClauseFinding = {
  finding_id: string;
  clause_ids: string[];
  type: CrossType;
  category: CrossCategory;
  /** Whose burden this is. risk_level and negotiation_needed are relative to the reviewing party. */
  burdened_party: ReviewingParty | "BOTH";
  risk_level: RiskLevel;
  /** Clause text excerpts the finding rests on (null in persisted copies). */
  evidence: { clause_id: string; quote: string | null }[];
  negotiation_needed: boolean;
  description: string;
  impact: string;
  recommended_action: string;
  basis: string;
  confidence: Confidence;
};

/** A protection the contract does not contain. Not a clause relation, so it is kept apart from cross_clause_findings. */
export type MissingProvision = {
  finding_id: string;
  label: string;
  impact: string;
  recommended_action: string;
  basis: string;
  risk_level: RiskLevel;
  confidence: Confidence;
};

export type NegotiationItem = {
  clause_id: string | null;
  priority: Priority;
  tier: NegotiationTier;
  reason: string;
  impact_if_unchanged: string;
  strategy: string;
  /** Always an estimate unless the counterparty has said so. */
  acceptance_note: { text: string; is_estimate: true };
};

export type AnalysisV2 = {
  analysis_id: string;
  document_id: string;
  analysis_version: number;
  review_context: {
    reviewing_party: ReviewingParty;
    counterparty: ReviewingParty;
    governing_law: string | null;
    purpose: string | null;
    service_mode: ServiceMode;
  };
  engine: { model_version: string; prompt_version: string; ruleset_version: string; schema_version: string };
  /** System-computed from clauses. Never produced by the model. */
  summary: {
    risk_count: number;
    caution_count: number;
    favorable_count: number;
    deferred_count: number;
    review_required_count: number;
    critical_findings: string[];
  };
  clauses: ClauseAnalysis[];
  cross_clause_findings: CrossClauseFinding[];
  missing_provisions: MissingProvision[];
  negotiation_plan: NegotiationItem[];
  pre_signing_checks: string[];
  limitations: string[];
  human_review: { status: "NOT_REVIEWED" | "IN_REVIEW" | "REVIEWED"; reviewer: string | null; reviewed_at: string | null };
  audit: { created_at: string; completed_at: string | null; input_hash: string; document_hash: string; extraction_version: string };
};

/* ---------------- JSON Schema (documentation + contract) ---------------- */

const str = { type: "string" };
const strArr = { type: "array", items: str };
const nullable = (schema: object) => ({ anyOf: [schema, { type: "null" }] });
const basis = {
  type: "object",
  required: ["statement", "confidence", "source", "general_principle"],
  properties: {
    statement: str,
    confidence: { enum: CONFIDENCE },
    source: nullable({ type: "object", required: ["document", "as_of"], properties: { document: str, article: nullable(str), locator: nullable(str), as_of: str } }),
    general_principle: { type: "boolean" },
  },
};
const revision = nullable({
  type: "object",
  required: ["text_en", "reason", "change_from_original", "protects", "negotiation_burden", "not_final_legal_text"],
  properties: { text_en: str, reason: str, change_from_original: str, protects: str, negotiation_burden: { enum: ["LOW", "MEDIUM", "HIGH"] }, not_final_legal_text: { const: true } },
});

export const analysisJsonSchema = {
  $schema: "https://json-schema.org/draft/2020-12/schema",
  $id: `nda-brief/analysis/${SCHEMA_VERSION}`,
  type: "object",
  required: ["analysis_id", "document_id", "analysis_version", "review_context", "engine", "summary", "clauses", "cross_clause_findings", "negotiation_plan", "limitations", "audit"],
  properties: {
    analysis_id: str,
    document_id: str,
    analysis_version: { type: "integer", minimum: 1 },
    review_context: {
      type: "object",
      required: ["reviewing_party", "governing_law", "purpose", "service_mode"],
      properties: { reviewing_party: { enum: REVIEWING_PARTIES }, counterparty: { enum: REVIEWING_PARTIES }, governing_law: nullable(str), purpose: nullable(str), service_mode: { enum: SERVICE_MODES } },
    },
    engine: { type: "object", required: ["model_version", "prompt_version", "ruleset_version", "schema_version"] },
    summary: { type: "object", required: ["risk_count", "caution_count", "favorable_count", "deferred_count", "critical_findings"] },
    clauses: {
      type: "array",
      items: {
        type: "object",
        required: ["clause_id", "title", "source_text", "position", "party_assessment", "risk_level", "negotiation_priority", "review_status", "legal_basis", "commercial_basis", "reasoning", "recommendations", "missing_information"],
        properties: {
          clause_id: str,
          title: str,
          source_text: nullable(str),
          obligations: strArr,
          rights: strArr,
          party_assessment: { type: "object", properties: { receiving_party: { enum: PARTY_POSITIONS }, disclosing_party: { enum: PARTY_POSITIONS } } },
          risk_level: nullable({ enum: RISK_LEVELS }),
          negotiation_priority: nullable({ enum: PRIORITIES }),
          review_status: { enum: REVIEW_STATUSES },
          deferral_reasons: { type: "array", items: { enum: DEFERRAL_REASONS } },
          legal_basis: { type: "array", items: basis },
          commercial_basis: { type: "array", items: basis },
          recommendations: { type: "object", properties: { minimum: revision, recommended: revision, strong_protection: revision } },
        },
      },
    },
    cross_clause_findings: { type: "array", items: { type: "object", required: ["clause_ids", "type", "description", "impact", "recommended_action", "basis"], properties: { type: { enum: CROSS_TYPES } } } },
    negotiation_plan: { type: "array", items: { type: "object", required: ["priority", "reason", "impact_if_unchanged", "strategy", "acceptance_note"] } },
    limitations: strArr,
    audit: { type: "object", required: ["created_at", "input_hash"] },
  },
} as const;

/* ---------------- Validator ---------------- */

type Errors = string[];
const isObj = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);
const oneOf = <T extends readonly string[]>(list: T, v: unknown): v is T[number] => typeof v === "string" && (list as readonly string[]).includes(v);

function checkBasis(items: unknown, path: string, errors: Errors) {
  if (!Array.isArray(items)) return void errors.push(`${path}: not an array`);
  items.forEach((item, i) => {
    const p = `${path}[${i}]`;
    if (!isObj(item)) return void errors.push(`${p}: not an object`);
    if (typeof item.statement !== "string" || !item.statement) errors.push(`${p}.statement missing`);
    if (!oneOf(CONFIDENCE, item.confidence)) errors.push(`${p}.confidence invalid`);
    if (typeof item.general_principle !== "boolean") errors.push(`${p}.general_principle missing`);
    if (item.source !== null) {
      if (!isObj(item.source) || typeof item.source.document !== "string" || typeof item.source.as_of !== "string") errors.push(`${p}.source needs document and as_of`);
    }
    // A legal statement without a checked source must be marked as a general principle, never presented as a statute or case.
    if (path.endsWith("legal_basis") && item.source === null && item.general_principle !== true && item.verification !== "CHECK_REQUIRED") errors.push(`${p}: legal basis without a source must be a general principle or flagged CHECK_REQUIRED`);
    if (path.endsWith("legal_basis") && item.verification === "CHECK_REQUIRED" && item.confidence !== "LOW") errors.push(`${p}: unverified citation must be LOW confidence`);
  });
}

function checkRevision(value: unknown, path: string, errors: Errors) {
  if (value === null) return;
  if (!isObj(value)) return void errors.push(`${path}: not an object`);
  for (const key of ["text_en", "reason", "change_from_original", "protects"]) if (typeof value[key] !== "string" || !value[key]) errors.push(`${path}.${key} missing`);
  if (!oneOf(["LOW", "MEDIUM", "HIGH"] as const, value.negotiation_burden)) errors.push(`${path}.negotiation_burden invalid`);
  if (value.not_final_legal_text !== true) errors.push(`${path}.not_final_legal_text must be true`);
  for (const key of ["purpose", "effect", "rejection_reason"]) if (typeof value[key] !== "string" || !value[key]) errors.push(`${path}.${key} missing`);
}

export function validateClause(c: unknown, path: string, errors: Errors) {
  if (!isObj(c)) return void errors.push(`${path}: not an object`);
  if (typeof c.clause_id !== "string" || !c.clause_id) errors.push(`${path}.clause_id missing`);
  if (typeof c.title !== "string") errors.push(`${path}.title missing`);
  if (c.source_text !== null && typeof c.source_text !== "string") errors.push(`${path}.source_text invalid`);
  for (const key of ["obligations", "rights", "reasoning", "missing_information"]) if (!Array.isArray(c[key])) errors.push(`${path}.${key} not an array`);
  const pa = c.party_assessment;
  if (!isObj(pa) || !oneOf(PARTY_POSITIONS, pa.receiving_party) || !oneOf(PARTY_POSITIONS, pa.disclosing_party)) errors.push(`${path}.party_assessment invalid`);
  if (c.risk_level !== null && !oneOf(RISK_LEVELS, c.risk_level)) errors.push(`${path}.risk_level invalid`);
  if (c.negotiation_priority !== null && !oneOf(PRIORITIES, c.negotiation_priority)) errors.push(`${path}.negotiation_priority invalid`);
  if (!oneOf(REVIEW_STATUSES, c.review_status)) errors.push(`${path}.review_status invalid`);
  if (!oneOf(JUDGMENT_STATUSES, c.judgment_status)) errors.push(`${path}.judgment_status invalid`);
  if (c.negotiation_tier !== null && !oneOf(NEGOTIATION_TIERS, c.negotiation_tier)) errors.push(`${path}.negotiation_tier invalid`);
  if (c.judgment_status === "HOLD" && (c.negotiation_tier !== null || c.risk_level !== null)) errors.push(`${path}: HOLD carries no risk level or negotiation tier`);
  if (c.judgment_status === "HOLD" && !c.status_reason) errors.push(`${path}: HOLD needs a reason`);
  if (c.legal_review !== "NOT_REVIEWED" && c.legal_review !== "REVIEWED") errors.push(`${path}.legal_review invalid`);
  // Negotiation need must agree with the risk level of the same clause.
  if (c.negotiation_tier === "MUST_FIX" && c.risk_level !== "HIGH") errors.push(`${path}: MUST_FIX requires HIGH risk`);
  if (c.negotiation_tier === "ACCEPTABLE" && c.risk_level === "HIGH") errors.push(`${path}: HIGH risk cannot be ACCEPTABLE`);
  const cv = c.client_view;
  if (c.risk_level === "HIGH" && (!isObj(cv) || !Array.isArray(cv.unfavorable) || cv.unfavorable.length === 0)) errors.push(`${path}: HIGH risk needs at least one unfavorable point`);
  if (!Array.isArray(c.interactions)) errors.push(`${path}.interactions not an array`);
  const pv = c.party_views;
  if (!isObj(pv) || !isObj(pv.receiving) || !isObj(pv.disclosing)) errors.push(`${path}.party_views invalid`);
  const reasons = Array.isArray(c.deferral_reasons) ? c.deferral_reasons : [];
  if (!reasons.every((r) => oneOf(DEFERRAL_REASONS, r))) errors.push(`${path}.deferral_reasons invalid`);
  if ((c.review_status === "DEFERRED" || c.review_status === "UNANALYZABLE") && reasons.length === 0) errors.push(`${path}: deferred clause needs a reason`);
  if (c.review_status === "DEFERRED" && c.risk_level !== null) errors.push(`${path}: deferred clause must not carry a risk level`);
  checkBasis(c.legal_basis, `${path}.legal_basis`, errors);
  checkBasis(c.commercial_basis, `${path}.commercial_basis`, errors);
  const rec = c.recommendations;
  if (!isObj(rec)) errors.push(`${path}.recommendations missing`);
  else for (const tier of ["minimum", "recommended", "strong_protection"]) checkRevision(rec[tier], `${path}.recommendations.${tier}`, errors);
}

export function validateAnalysis(value: unknown): { ok: boolean; errors: string[] } {
  const errors: Errors = [];
  if (!isObj(value)) return { ok: false, errors: ["root: not an object"] };
  for (const key of ["analysis_id", "document_id"]) if (typeof value[key] !== "string" || !value[key]) errors.push(`${key} missing`);
  if (!Number.isInteger(value.analysis_version) || (value.analysis_version as number) < 1) errors.push("analysis_version invalid");
  const ctx = value.review_context;
  if (!isObj(ctx) || !oneOf(REVIEWING_PARTIES, ctx.reviewing_party) || !oneOf(SERVICE_MODES, ctx.service_mode)) errors.push("review_context invalid");
  const engine = value.engine;
  if (!isObj(engine) || ["model_version", "prompt_version", "ruleset_version", "schema_version"].some((k) => typeof engine[k] !== "string")) errors.push("engine invalid");
  if (!Array.isArray(value.clauses)) errors.push("clauses not an array");
  else value.clauses.forEach((c, i) => validateClause(c, `clauses[${i}]`, errors));
  const clauseIds = new Set(Array.isArray(value.clauses) ? (value.clauses as ClauseAnalysis[]).map((c) => c.clause_id) : []);
  if (!Array.isArray(value.cross_clause_findings)) errors.push("cross_clause_findings not an array");
  else value.cross_clause_findings.forEach((f, i) => {
    if (!isObj(f) || !oneOf(CROSS_TYPES, f.type) || !Array.isArray(f.clause_ids) || typeof f.basis !== "string" || !f.basis || !oneOf(RISK_LEVELS, f.risk_level) || !Array.isArray(f.evidence)) return void errors.push(`cross_clause_findings[${i}] invalid`);
    if (f.category !== CATEGORY_OF[f.type as CrossType]) errors.push(`cross_clause_findings[${i}]: category does not match type`);
    if ((f.clause_ids as string[]).length < 2) errors.push(`cross_clause_findings[${i}]: a clause relation needs two or more clauses`);
    if ((f.clause_ids as string[]).some((id) => !clauseIds.has(id))) errors.push(`cross_clause_findings[${i}]: unknown clause id`);
  });
  if (!Array.isArray(value.missing_provisions)) errors.push("missing_provisions not an array");
  if (Array.isArray(value.clauses)) {
    (value.clauses as ClauseAnalysis[]).forEach((c, i) => {
      for (const x of c.interactions ?? []) if (x.with_clause_ids.some((id) => !clauseIds.has(id))) errors.push(`clauses[${i}].interactions: unknown clause id`);
    });
    // Every MUST_FIX clause must reach the pre-signing list, so the contract-level view cannot drop a clause-level must-fix.
    const checks = Array.isArray(value.pre_signing_checks) ? (value.pre_signing_checks as string[]) : [];
    for (const c of value.clauses as ClauseAnalysis[]) if (c.negotiation_tier === "MUST_FIX" && !checks.includes(c.title)) errors.push(`pre_signing_checks misses MUST_FIX clause ${c.title}`);
    if (isObj(value.summary) && Array.isArray(value.summary.critical_findings)) {
      const high = (value.clauses as ClauseAnalysis[]).filter((c) => c.risk_level === "HIGH").map((c) => c.title);
      for (const line of value.summary.critical_findings as string[]) if (!high.some((t) => line.startsWith(`${t}:`))) errors.push(`summary.critical_findings lists a clause that is not HIGH: ${line.slice(0, 40)}`);
    }
  }
  if (!Array.isArray(value.negotiation_plan)) errors.push("negotiation_plan not an array");
  else value.negotiation_plan.forEach((n, i) => {
    if (!isObj(n) || !oneOf(PRIORITIES, n.priority) || !oneOf(NEGOTIATION_TIERS, n.tier) || !isObj(n.acceptance_note) || n.acceptance_note.is_estimate !== true) errors.push(`negotiation_plan[${i}] invalid`);
  });
  if (!Array.isArray(value.limitations)) errors.push("limitations not an array");
  const audit = value.audit;
  if (!isObj(audit) || typeof audit.input_hash !== "string" || typeof audit.created_at !== "string") errors.push("audit invalid");
  // Counts must equal what the clauses say: the summary is system-computed, never free text from a model.
  if (Array.isArray(value.clauses) && isObj(value.summary)) {
    const expected = computeSummary(value.clauses as ClauseAnalysis[]);
    for (const key of ["risk_count", "caution_count", "favorable_count", "deferred_count"] as const) {
      if (value.summary[key] !== expected[key]) errors.push(`summary.${key} does not match clauses`);
    }
  } else errors.push("summary missing");
  return { ok: errors.length === 0, errors };
}

export function computeSummary(clauses: ClauseAnalysis[]) {
  const pick = (fn: (c: ClauseAnalysis) => boolean) => clauses.filter(fn).length;
  return {
    risk_count: pick((c) => c.risk_level === "HIGH"),
    caution_count: pick((c) => c.risk_level === "MEDIUM"),
    favorable_count: pick((c) => c.risk_level === "LOW"),
    deferred_count: pick((c) => c.review_status === "DEFERRED" || c.review_status === "UNANALYZABLE"),
    review_required_count: pick((c) => c.review_status === "REVIEW_REQUIRED"),
  };
}
