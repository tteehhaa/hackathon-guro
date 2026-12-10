/**
 * NDA Brief 2.0 engine. Pure and deterministic: builds the structured analysis from the
 * existing review result (rules + optional model findings) and the normalized text.
 * Runs on server and client (no node-only imports).
 */
import { sha256Hex } from "../sha256";
import type { Color, Finding, ReviewBody, Role } from "../types";
import { knowledgeFor } from "./knowledge";
import {
  ENGINE_RULESET_VERSION,
  SCHEMA_VERSION,
  computeSummary,
  type AnalysisV2,
  type Basis,
  type ClauseAnalysis,
  CATEGORY_OF,
  type CrossClauseFinding,
  type MissingProvision,
  type DeferralReason,
  type JudgmentStatus,
  type NegotiationTier,
  type NegotiationItem,
  type PartyPosition,
  type Priority,
  type ReviewStatus,
  type ReviewingParty,
  type Revision,
  type RiskLevel,
  type ServiceMode,
} from "./schema";

export const EXTRACTION_VERSION = "x1";

export const PARTY_OF_ROLE: Record<Role, ReviewingParty> = {
  receiving: "RECEIVING_PARTY",
  disclosing: "DISCLOSING_PARTY",
  mutual: "MUTUAL",
};

export type EngineOptions = {
  documentId?: string;
  analysisVersion?: number;
  analysisId?: string;
  governingLaw?: string | null;
  serviceMode?: ServiceMode;
  now?: string;
};

const RISK_OF: Record<Color, RiskLevel | null> = { red: "HIGH", yellow: "MEDIUM", green: "LOW", review: null };
const PRIORITY_RANK: Record<Priority, number> = { P0: 0, P1: 1, P2: 2, P3: 3 };

function position(self: Color, other: Color): PartyPosition {
  if (self === "review") return "UNDETERMINED";
  if (self === "red") return "UNFAVORABLE";
  if (self === "yellow") return "SOMEWHAT_UNFAVORABLE";
  return other === "red" || other === "yellow" ? "FAVORABLE" : "NEUTRAL";
}

/** What the party not burdened by the clause gains from it (rule clauses). */
const BENEFIT: Record<string, string> = {
  term_survival: "정보가 기간 제한 없이 보호되어 주는 쪽의 정보 관리 부담이 줄어듭니다.",
  residuals: "기억에 남은 정보를 쓸 수 있어 받는 쪽의 사업·개발 자유가 넓어집니다.",
  non_solicit: "상대방의 채용·경쟁 활동을 막아 인력과 사업을 보호할 수 있습니다.",
  indemnity: "위반 시 손해를 넓게 보전받을 수 있습니다.",
  remedies: "분쟁 시 금지명령 등 구제를 쉽게 청구할 수 있습니다.",
  retention: "종료 후에도 자료를 보관할 수 있어 반환·파기 부담이 없습니다.",
  scope: "표시하지 않은 정보까지 보호받을 수 있습니다.",
  strict_liability: "과실 입증 없이 유출 책임을 물을 수 있습니다.",
  jurisdiction: "자기 쪽 관할에서 분쟁을 진행해 비용과 절차 부담이 적습니다.",
  compelled_disclosure: "법적 요구가 있으면 의무 위반 없이 공개할 수 있습니다.",
  return_archive: "보관용 사본을 남겨 법적 기록 의무에 대응할 수 있습니다.",
};
const DIMENSION: Record<string, NonNullable<Basis["dimension"]>> = {
  term_survival: "security", residuals: "business", non_solicit: "business", indemnity: "cost", remedies: "dispute",
  retention: "security", scope: "operations", strict_liability: "cost", jurisdiction: "dispute", compelled_disclosure: "security", return_archive: "security",
};
const REJECTION: Record<Revision["negotiation_burden"], string> = {
  LOW: "변경 폭이 작아 상대방이 거절할 이유가 적을 것으로 추정합니다.",
  MEDIUM: "상대방의 관리 부담이나 보호 범위가 바뀌어 일부 조정을 요구할 수 있다고 추정합니다.",
  HIGH: "상대방의 보호가 크게 줄어 거절할 가능성이 높다고 추정합니다.",
};
const TIER_OF: Record<Priority, NegotiationTier> = { P0: "MUST_FIX", P1: "SHOULD_NEGOTIATE", P2: "SHOULD_NEGOTIATE", P3: "ACCEPTABLE" };
const TIER_REASON: Record<NegotiationTier, string> = {
  MUST_FIX: "책임 범위가 넓고 서명 후에는 되돌리기 어려운 부담이라 계약 체결 전에 수정이 필요합니다.",
  SHOULD_NEGOTIATE: "부담이 있지만 협상으로 줄일 수 있는 사항입니다.",
  ACCEPTABLE: "현재 문안으로 수용할 수 있는 사항입니다.",
};
const JUDGMENT_OF: Record<ReviewStatus, JudgmentStatus> = { CONFIRMED: "CONFIRMED", REVIEW_REQUIRED: "PARTIAL", DEFERRED: "HOLD", UNANALYZABLE: "HOLD" };

function revision(tier: { text_en: string; change: string; protects: string; burden: Revision["negotiation_burden"] } | undefined, reason: string): Revision | null {
  if (!tier) return null;
  return {
    text_en: tier.text_en,
    reason,
    change_from_original: tier.change,
    protects: tier.protects,
    negotiation_burden: tier.burden,
    not_final_legal_text: true,
    purpose: reason,
    effect: `${tier.change} 보호되는 부분: ${tier.protects}.`,
    rejection_reason: REJECTION[tier.burden],
  };
}

function modelRevision(option: { text_en: string; purpose: string; effect: string; rejection_reason: string }, burden: Revision["negotiation_burden"]): Revision {
  return {
    text_en: option.text_en,
    reason: option.purpose,
    change_from_original: option.effect,
    protects: option.effect,
    negotiation_burden: burden,
    not_final_legal_text: true,
    purpose: option.purpose,
    effect: option.effect,
    rejection_reason: option.rejection_reason || REJECTION[burden],
  };
}

function priorityFor(risk: RiskLevel | null, critical: boolean): Priority | null {
  if (risk === "HIGH") return critical ? "P0" : "P1";
  if (risk === "MEDIUM") return "P2";
  if (risk === "LOW") return "P3";
  return null;
}

function statusFor(finding: Finding, risk: RiskLevel | null, governingLaw: string | null): { status: ReviewStatus; reasons: DeferralReason[] } {
  const d = finding.detail;
  if (d?.judgment_status === "HOLD") return { status: "DEFERRED", reasons: d.source_references.length ? ["INSUFFICIENT_FACTS"] : ["INSUFFICIENT_FACTS", "LEGAL_EXPERT_REQUIRED"] };
  if (finding.issue_type === "other" && finding.color === "review") {
    return { status: "DEFERRED", reasons: finding.source === "ai" ? ["LEGAL_EXPERT_REQUIRED"] : ["NO_RULE_MATCHED", "LEGAL_EXPERT_REQUIRED"] };
  }
  if (risk === null) return { status: "DEFERRED", reasons: ["INSUFFICIENT_FACTS"] };
  const reasons: DeferralReason[] = [];
  if ((finding.source === "ai" && d?.judgment_status !== "CONFIRMED") || finding.confidence === "low") reasons.push("LEGAL_EXPERT_REQUIRED");
  if (!governingLaw && risk !== "LOW") reasons.push("GOVERNING_LAW_UNKNOWN");
  if (d?.legal_basis.some((b) => b.verification === "CHECK_REQUIRED")) reasons.push("EXTERNAL_LAW_CHECK_REQUIRED");
  return { status: reasons.length ? "REVIEW_REQUIRED" : "CONFIRMED", reasons };
}

const HURT = ["UNFAVORABLE", "SOMEWHAT_UNFAVORABLE"];

function ruleViews(finding: Finding, k: ReturnType<typeof knowledgeFor>, receiving: PartyPosition, disclosing: PartyPosition) {
  const views = { receiving: { favorable: [] as string[], unfavorable: [] as string[] }, disclosing: { favorable: [] as string[], unfavorable: [] as string[] } };
  const burden = k.commercial || finding.reason;
  const gain = BENEFIT[finding.issue_type] ?? "상대방이 부담을 지는 조항입니다.";
  const raisedFor = new Set((finding.interactions ?? []).filter((x) => x.raised).map((x) => x.for_party));
  for (const [key, pos] of [["receiving", receiving], ["disclosing", disclosing]] as const) {
    // A colour raised by another clause: the clause's own benefit stays, the burden comes from the interaction.
    if (raisedFor.has(key)) views[key].favorable.push(gain);
    else if (HURT.includes(pos)) views[key].unfavorable.push(burden);
    if (pos === "FAVORABLE") views[key].favorable.push(gain);
    if (pos === "NEUTRAL") views[key].favorable.push("양측에 같은 기준이 적용되는 통상적인 조항입니다.");
  }
  return views;
}

/** Add interaction effects to the party views, so each clause card shows how other clauses change it. */
function withInteractions(views: ReturnType<typeof ruleViews>, finding: Finding) {
  const out = { receiving: { favorable: [...views.receiving.favorable], unfavorable: [...views.receiving.unfavorable] }, disclosing: { favorable: [...views.disclosing.favorable], unfavorable: [...views.disclosing.unfavorable] } };
  for (const x of finding.interactions ?? []) {
    const side = out[x.for_party][x.tone];
    if (!side.includes(x.effect)) side.push(x.effect);
  }
  return out;
}

/** Negotiation need must agree with the clause's own risk: MUST_FIX only at HIGH, never ACCEPTABLE at HIGH, LOW is acceptable. */
function fitTier(tier: NegotiationTier | null, risk: RiskLevel | null, fallback: NegotiationTier | null): NegotiationTier | null {
  if (!risk) return null;
  if (risk === "LOW") return "ACCEPTABLE";
  if (!tier) return fallback;
  if (tier === "MUST_FIX" && risk !== "HIGH") return "SHOULD_NEGOTIATE";
  if (tier === "ACCEPTABLE" && risk === "HIGH") return fallback && fallback !== "ACCEPTABLE" ? fallback : "SHOULD_NEGOTIATE";
  return tier;
}

function clauseOf(finding: Finding, body: ReviewBody, text: string, governingLaw: string | null): ClauseAnalysis {
  const chunk = body.chunks.find((item) => item.id === finding.clause_id);
  const role = body.role;
  const k = knowledgeFor(finding.issue_type);
  const d = finding.detail;
  // The model's priority, reasons and revisions were written for its own colour. If rules or clause interactions
  // made the final colour more severe, those would contradict the clause's risk, so the rule-side ones are used.
  const SEV: Record<Color, number> = { review: 0, green: 1, yellow: 2, red: 3 };
  const outranked = Boolean(finding.signals && SEV[finding.colors[role]] > SEV[finding.signals.ai[role]]);
  const ownDetail = d && d.for_role === role && !outranked ? d : undefined;
  const color = finding.colors[role];
  const risk = RISK_OF[color];
  const receiving = position(finding.colors.receiving, finding.colors.disclosing);
  const disclosing = position(finding.colors.disclosing, finding.colors.receiving);
  const both = HURT.includes(receiving) && HURT.includes(disclosing);
  const customary = finding.colors.receiving === "green" && finding.colors.disclosing === "green";
  const { status, reasons } = statusFor(finding, risk, governingLaw);
  const judgment = JUDGMENT_OF[status];
  const held = judgment === "HOLD";
  const views = withInteractions(d ? d.party_assessments : ruleViews(finding, k, receiving, disclosing), finding);
  const stableOf = (id: number) => body.chunks.find((item) => item.id === id)?.stableId ?? `clause-${id}`;
  const interactions: ClauseAnalysis["interactions"] = [
    ...(finding.interactions ?? []).map((x) => ({
      with_clause_ids: x.clause_ids.map(stableOf),
      effect: x.effect,
      for_party: x.for_party === "receiving" ? ("RECEIVING_PARTY" as const) : ("DISCLOSING_PARTY" as const),
      changes_risk: x.raised,
      source: x.source,
    })),
    ...(d?.related_clauses ?? []).map((r) => ({ with_clause_ids: [stableOf(r.clause_id)], effect: r.effect, for_party: "BOTH" as const, changes_risk: false, source: "ai" as const })),
  ];
  const linkTiers = (finding.interactions ?? []).find((x) => x.raised && x.tiers && (role === "mutual" || x.for_party === role))?.tiers;

  const favorable: string[] = [];
  const unfavorable: string[] = [];
  if (role === "mutual") {
    favorable.push(...views.receiving.favorable.map((t) => `받는 쪽: ${t}`), ...views.disclosing.favorable.map((t) => `주는 쪽: ${t}`));
    unfavorable.push(...views.receiving.unfavorable.map((t) => `받는 쪽: ${t}`), ...views.disclosing.unfavorable.map((t) => `주는 쪽: ${t}`));
  } else {
    favorable.push(...views[role].favorable);
    unfavorable.push(...views[role].unfavorable);
  }
  if (both && !d) unfavorable.push("양측 모두에게 부담이 될 수 있습니다.");

  const evaluated = risk === "HIGH" || risk === "MEDIUM" || Boolean(d);
  const quote = finding.quote_span ? text.slice(finding.quote_span.start, finding.quote_span.end) || finding.quote : finding.quote;
  const legal: Basis[] = d
    ? d.legal_basis.map((b) => ({
        statement: b.principle,
        application: b.application,
        uncertainty: b.uncertainty,
        verification: b.verification,
        confidence: b.verification === "CHECK_REQUIRED" || !governingLaw ? ("LOW" as const) : ("MEDIUM" as const),
        source: null,
        general_principle: b.verification === "GENERAL_PRINCIPLE",
      }))
    : evaluated && k.legal
      ? [{
          statement: k.legal,
          application: quote ? `"${quote.slice(0, 80)}" 문구에 적용됩니다.` : "이 조항 전체에 적용됩니다.",
          uncertainty: governingLaw ? `${governingLaw} 기준의 법령·판례는 확인하지 않았습니다.` : "준거법이 확인되지 않아 이 원칙이 그대로 적용되는지 확인해야 합니다.",
          verification: "GENERAL_PRINCIPLE" as const,
          confidence: governingLaw ? ("MEDIUM" as const) : ("LOW" as const),
          source: null,
          general_principle: true,
        }]
      : [];
  const commercial: Basis[] = d
    ? d.commercial_basis.map((c) => ({ statement: c.note, dimension: c.dimension, confidence: "MEDIUM" as const, source: null, general_principle: true }))
    : evaluated
      ? [
          ...(k.commercial ? [{ statement: k.commercial, dimension: DIMENSION[finding.issue_type] ?? ("business" as const), confidence: "MEDIUM" as const, source: null, general_principle: true }] : []),
          ...(k.operational ? [{ statement: k.operational, dimension: "operations" as const, confidence: "MEDIUM" as const, source: null, general_principle: true }] : []),
        ]
      : [];

  const priority = held ? null : priorityFor(risk, Boolean(k.critical));
  const ruleTier = priority ? TIER_OF[priority] : null;
  const tier: NegotiationTier | null = held ? null : fitTier(ownDetail?.negotiation_priority ?? ruleTier, risk, ruleTier);
  const protects = k.protects;
  const offer = !held && tier !== "ACCEPTABLE" && (risk === "HIGH" || risk === "MEDIUM") && k.tiers && (role === "mutual" || protects === role);
  const modelOptions = !held && tier !== "ACCEPTABLE" && ownDetail?.revision_options ? ownDetail.revision_options : null;
  const linked = !held && !offer && !modelOptions && tier !== "ACCEPTABLE" && (risk === "HIGH" || risk === "MEDIUM") && linkTiers ? linkTiers : null;
  const aiDraft = !offer && !modelOptions && !linked && risk === "HIGH" && finding.suggestion
    ? { text_en: finding.suggestion, change: "검토 결과의 수정 예시입니다.", protects: finding.issue, burden: "MEDIUM" as const }
    : undefined;

  const missing: string[] = [];
  if (!governingLaw && risk !== "LOW") missing.push("준거법이 확인되지 않아 법적 효력은 판단하지 않았습니다.");
  if (held) missing.push("조항의 실제 운영 방식과 당사자 의사를 확인해야 합니다.");
  if (legal.some((b) => b.verification === "CHECK_REQUIRED")) missing.push("법률 근거 확인 필요: 언급된 법령·판례는 확인되지 않았습니다.");

  const start = chunk?.start ?? finding.quote_span?.start ?? null;
  const end = chunk?.end ?? finding.quote_span?.end ?? null;
  const refs = d?.source_references.length
    ? d.source_references
    : finding.quote_span
      ? [{ quote, start: finding.quote_span.start, end: finding.quote_span.end }]
      : [];
  return {
    clause_id: chunk?.stableId ?? `clause-${finding.clause_id}`,
    title: chunk ? [chunk.number, chunk.heading].filter(Boolean).join(" ") || `조항 ${finding.clause_id}` : `조항 ${finding.clause_id}`,
    source_text: start !== null && end !== null && text ? text.slice(start, end) : finding.quote || null,
    position: { page: null, start_offset: start, end_offset: end },
    meaning: d?.core || (k.meaning === knowledgeFor("other").meaning ? finding.reason : k.meaning),
    issue_type: finding.issue_type,
    obligations: d?.obligations.length ? d.obligations : k.obligations,
    rights: d?.rights.length ? d.rights : k.rights,
    restrictions: k.restrictions,
    exceptions: k.exceptions,
    party_assessment: { receiving_party: receiving, disclosing_party: disclosing, both_unfavorable: both, customary },
    party_views: views,
    client_view: { favorable, unfavorable },
    risk_level: held ? null : risk,
    negotiation_priority: priority,
    negotiation_tier: tier,
    priority_reason: tier ? (ownDetail?.negotiation_priority === tier && ownDetail.priority_reason) || TIER_REASON[tier] : "",
    review_status: status,
    judgment_status: judgment,
    legal_review: "NOT_REVIEWED",
    status_reason: d?.status_reason ?? (held ? "근거가 부족해 판단을 보류했습니다." : status === "REVIEW_REQUIRED" ? "일부 근거만 확인되어 제한적으로 판단했습니다." : null),
    confidence: finding.confidence === "high" ? "HIGH" : finding.confidence === "medium" ? "MEDIUM" : "LOW",
    source_references: refs,
    interactions,
    deferral_reasons: reasons,
    legal_basis: legal,
    commercial_basis: commercial,
    operational_impact: evaluated ? k.operational || null : null,
    reasoning: [finding.reason, ...finding.checks].filter(Boolean),
    recommendations: modelOptions
      ? {
          minimum: modelRevision(modelOptions.minimum, "LOW"),
          recommended: modelRevision(modelOptions.recommended, "MEDIUM"),
          strong_protection: modelRevision(modelOptions.strong, "HIGH"),
        }
      : linked
        ? {
            minimum: revision(linked.minimum, "기존 구조를 유지하며 다른 조항과 겹쳐 생기는 부담만 줄입니다."),
            recommended: revision(linked.recommended, "조항 사이의 영향을 고려해 의뢰인의 이익을 합리적으로 보호합니다."),
            strong_protection: revision(linked.strong, "다른 조항과 겹쳐 생기는 위험을 최대한 줄입니다."),
          }
      : offer && k.tiers
        ? {
            minimum: revision(k.tiers.minimum, "기존 구조를 유지하며 가장 큰 불이익만 제거합니다."),
            recommended: revision(k.tiers.recommended, "법적·상업적 균형을 고려해 의뢰인의 이익을 합리적으로 보호합니다."),
            strong_protection: revision(k.tiers.strong, "의뢰인의 위험을 최대한 줄입니다."),
          }
        : { minimum: null, recommended: revision(aiDraft, "검토 결과의 수정 예시를 그대로 옮겼습니다."), strong_protection: null },
    missing_information: missing,
    generated_by: finding.source,
  };
}

const PERPETUAL = /in perpetuity|indefinitely|without time limit|무기한/i;
const FINITE = /\(\d+\)\s*years?|\b\d+\s*years?\b|\d+\s*년/i;
const LIABILITY_CAP = /limitation of liability|shall not exceed|in no event shall[^.]{0,80}liable|책임의?\s*한도|상한/i;
const MARKED = /marked|designated|identified as confidential|표시/i;
const UNLIMITED = /any and all (?:losses|damages)|all losses|without limit|unlimited|한도 없이|모든 손해/i;
const INJUNCTIVE = /injunctive|specific performance|equitable relief|금지명령|가처분/i;
const CUMULATIVE = /in addition to|cumulative|without prejudice to|이에 더하여|별도로/i;

/** Contract-level structure analysis. Flags effects, not shared vocabulary. */
export function crossClauseFindings(clauses: ClauseAnalysis[], role: Role): CrossClauseFinding[] {
  const out: CrossClauseFinding[] = [];
  const byType = (type: string) => clauses.filter((c) => c.issue_type === type);
  const text = (c: ClauseAnalysis) => c.source_text ?? "";
  const RISK_BY_TYPE: Record<CrossClauseFinding["type"], RiskLevel> = {
    CONFLICT: "HIGH", DUPLICATE_DIFFERENT_TERMS: "MEDIUM", LIMITS_OTHER_CLAUSE: "MEDIUM", DEFINITION_MISMATCH: "MEDIUM", RIGHTS_OBLIGATIONS_ASYMMETRY: "MEDIUM",
    LIABILITY_IMBALANCE: "HIGH", TERM_INCONSISTENCY: "MEDIUM", EXCEPTION_OVERRIDES: "HIGH", CUMULATIVE_REMEDIES: "MEDIUM", TERMINATION_RETURN_MISMATCH: "MEDIUM", COMPOUNDED_EXPOSURE: "HIGH",
  };
  const byId = new Map(clauses.map((c) => [c.clause_id, c]));
  const me = PARTY_OF_ROLE[role];
  /** Who carries the burden of a one-sided clause set, from the clauses' own party positions. */
  const burdenOf = (items: ClauseAnalysis[]): CrossClauseFinding["burdened_party"] => {
    const r = items.some((c) => HURT.includes(c.party_assessment.receiving_party));
    const d = items.some((c) => HURT.includes(c.party_assessment.disclosing_party));
    return r && d ? "BOTH" : r ? "RECEIVING_PARTY" : d ? "DISCLOSING_PARTY" : "BOTH";
  };
  const add = (f: Omit<CrossClauseFinding, "finding_id" | "risk_level" | "evidence" | "negotiation_needed" | "category" | "burdened_party"> & { risk_level?: RiskLevel; burdened_party?: CrossClauseFinding["burdened_party"] }) => {
    const burdened = f.burdened_party ?? "BOTH";
    // Risk is relative to the reviewing party: a burden that falls only on the counterparty is not our risk.
    const ours = burdened === "BOTH" || role === "mutual" || burdened === me;
    const risk = ours ? f.risk_level ?? RISK_BY_TYPE[f.type] : "LOW";
    const evidence = f.clause_ids.map((id) => {
      const c = byId.get(id);
      const quote = c?.source_references[0]?.quote ?? c?.source_text?.slice(0, 160) ?? null;
      return { clause_id: id, quote };
    });
    const impact = ours ? f.impact : `${f.impact} 이 부담은 상대방(${burdened === "RECEIVING_PARTY" ? "받는 쪽" : "주는 쪽"})에게 있습니다.`;
    out.push({ ...f, impact, burdened_party: burdened, category: CATEGORY_OF[f.type], risk_level: risk, evidence, negotiation_needed: risk !== "LOW", finding_id: `x${out.length + 1}` });
  };

  // Duration clauses can sit under any heading ("Term", "Survival"): read every clause that sets how long the duty lasts.
  const duty = (c: ClauseAnalysis) => /obligation|confidential|의무|비밀/i.test(text(c));
  const perpetual = clauses.filter((c) => duty(c) && PERPETUAL.test(text(c)));
  const finite = clauses.filter((c) => duty(c) && !PERPETUAL.test(text(c)) && FINITE.test(text(c)));
  if (perpetual.length && finite.length) {
    add({
      clause_ids: [...perpetual, ...finite].map((c) => c.clause_id),
      type: "TERM_INCONSISTENCY",
      description: "한 조항은 의무 기간을 정하고, 다른 조항은 기간 없이 의무를 이어 가게 합니다.",
      impact: "의무가 언제 끝나는지 해석 다툼이 생길 수 있습니다.",
      recommended_action: "기간 조항 하나로 통일하고 예외(영업비밀 등)를 명시합니다.",
      basis: "두 조항이 같은 의무의 종료 시점을 서로 다르게 정합니다.",
      confidence: "MEDIUM",
    });
  }

  const retention = byType("retention");
  const returns = byType("return_destroy");
  if (retention.length && returns.length) {
    add({
      clause_ids: [...returns, ...retention].map((c) => c.clause_id),
      type: "CONFLICT",
      description: "반환·파기 의무 조항과 보관을 허용하는 조항이 함께 있습니다.",
      impact: "종료 후 자료를 돌려받을 수 있는지 불명확합니다.",
      recommended_action: "보관 허용 범위를 좁히고 보관 사본에도 의무가 계속됨을 밝힙니다.",
      basis: "한 조항의 의무를 다른 조항이 면제합니다.",
      confidence: "MEDIUM",
    });
  }

  const residuals = byType("residuals");
  const duties = [...byType("obligations"), ...byType("definition"), ...byType("scope")];
  if (residuals.length && duties.length) {
    add({
      clause_ids: [...residuals, ...duties].map((c) => c.clause_id),
      type: "EXCEPTION_OVERRIDES",
      burdened_party: "BOTH",
      risk_level: role === "receiving" ? "MEDIUM" : "HIGH",
      description: "잔존 지식 예외가 비밀정보 정의·비밀유지 의무의 보호 범위를 줄입니다.",
      impact: role === "receiving"
        ? "받는 쪽은 기억에 남은 정보를 쓸 수 있지만, '기억'의 경계가 없어 그 사용이 의무 위반인지 다툼이 생길 수 있습니다."
        : "기억에 남았다는 이유로 표시하지 않은 정보까지 상대방이 자유롭게 쓸 수 있습니다.",
      recommended_action: role === "receiving" ? "'unaided memory'를 정의하고 그 사용이 책임·배상으로 이어지지 않게 정합니다." : "잔존 지식에서 영업비밀·문서를 제외하거나 조항을 삭제합니다.",
      basis: "예외 조항이 의무 조항의 적용 대상을 제외합니다.",
      confidence: "MEDIUM",
    });
  }

  const liability = [...byType("indemnity"), ...byType("remedies")].filter((c) => c.party_assessment.receiving_party === "UNFAVORABLE" || c.party_assessment.disclosing_party === "UNFAVORABLE");
  const capped = clauses.some((c) => LIABILITY_CAP.test(text(c)));
  if (liability.length && !capped) {
    add({
      clause_ids: liability.map((c) => c.clause_id),
      type: "LIABILITY_IMBALANCE",
      burdened_party: burdenOf(liability),
      description: "한쪽에만 책임·구제를 두고, 책임 상한 조항은 없습니다.",
      impact: "위반 시 책임 범위가 정해지지 않아 부담이 커질 수 있습니다.",
      recommended_action: "책임 상한 또는 직접 손해 한정 조항을 추가합니다.",
      basis: "책임 조항은 있으나 이를 제한하는 조항이 계약 전체에 없습니다.",
      confidence: "MEDIUM",
    });
  }

  const broad = byType("scope");
  const marked = byType("definition").filter((c) => MARKED.test(text(c)));
  if (broad.length && marked.length) {
    add({
      clause_ids: [...marked, ...broad].map((c) => c.clause_id),
      type: "DEFINITION_MISMATCH",
      description: "정의 조항은 표시된 정보만 비밀정보로 보지만, 다른 조항은 표시 여부와 관계없이 넓게 정합니다.",
      impact: "어떤 정보가 보호 대상인지 해석이 갈립니다.",
      recommended_action: "정의 조항 하나로 범위를 통일합니다.",
      basis: "같은 용어의 범위를 두 조항이 다르게 정합니다.",
      confidence: "MEDIUM",
    });
  }

  const indemnities = byType("indemnity");
  const unlimited = indemnities.filter((c) => UNLIMITED.test(text(c)));
  const caps = clauses.filter((c) => !indemnities.includes(c) && LIABILITY_CAP.test(text(c)));
  if (unlimited.length && caps.length) {
    add({
      clause_ids: [...caps, ...unlimited].map((c) => c.clause_id),
      type: "CONFLICT",
      description: "책임 제한 조항이 있지만, 배상 조항은 모든 손해를 한도 없이 보전하도록 정합니다.",
      impact: "어느 조항이 우선하는지에 따라 책임 범위가 크게 달라집니다.",
      recommended_action: "배상 조항이 책임 제한 조항의 적용을 받는다고 명시합니다.",
      basis: "같은 손해에 대해 한 조항은 상한을 두고 다른 조항은 상한을 두지 않습니다.",
      confidence: "MEDIUM",
    });
  }

  const injunctive = clauses.filter((c) => INJUNCTIVE.test(text(c)));
  if (indemnities.length && injunctive.length && injunctive.some((c) => CUMULATIVE.test(text(c)) || /without (?:proof|the necessity)/i.test(text(c)))) {
    add({
      clause_ids: [...injunctive, ...indemnities].map((c) => c.clause_id),
      type: "CUMULATIVE_REMEDIES",
      burdened_party: burdenOf(indemnities),
      description: "금지명령 같은 구제와 손해배상을 함께 청구할 수 있게 되어 있습니다.",
      impact: "한 번의 위반에 여러 구제가 겹쳐 부담이 커질 수 있습니다.",
      recommended_action: "구제수단의 요건(위반 입증)과 중복 청구 제한을 정합니다.",
      basis: "구제 조항과 배상 조항이 같은 위반에 각각 적용됩니다.",
      confidence: "MEDIUM",
    });
  }

  const returnClauses = [...byType("return_destroy"), ...byType("return_archive")];
  if (returnClauses.length && !returnClauses.some((c) => /terminat|expir|종료|만료/i.test(text(c))) && returnClauses.every((c) => /upon (?:written )?request|요청/i.test(text(c)))) {
    add({
      clause_ids: returnClauses.map((c) => c.clause_id),
      type: "TERMINATION_RETURN_MISMATCH",
      burdened_party: "DISCLOSING_PARTY",
      description: "반환·파기 의무가 상대방의 요청이 있을 때만 생기고, 계약 종료와는 연결되어 있지 않습니다.",
      impact: "계약이 끝나도 요청이 없으면 자료가 남을 수 있습니다.",
      recommended_action: "계약 종료·만료 시에도 반환·파기 의무가 생기도록 정합니다.",
      basis: "종료 조건과 반환 조건이 서로 다른 시점을 기준으로 합니다.",
      confidence: "LOW",
      risk_level: "LOW",
    });
  }

  const hurtsReceiving = clauses.filter((c) => c.party_assessment.receiving_party === "UNFAVORABLE");
  const hurtsDisclosing = clauses.filter((c) => c.party_assessment.disclosing_party === "UNFAVORABLE");
  const [heavy, light, side] = hurtsReceiving.length >= hurtsDisclosing.length ? [hurtsReceiving, hurtsDisclosing, "받는 쪽"] : [hurtsDisclosing, hurtsReceiving, "주는 쪽"];
  if (heavy.length >= 2 && light.length === 0) {
    add({
      clause_ids: heavy.map((c) => c.clause_id),
      type: "RIGHTS_OBLIGATIONS_ASYMMETRY",
      burdened_party: side === "받는 쪽" ? "RECEIVING_PARTY" : "DISCLOSING_PARTY",
      description: `불리한 조항이 ${side}에만 ${heavy.length}개 몰려 있습니다.`,
      impact: "계약 전체의 권리·의무가 한쪽으로 기울어 있습니다.",
      recommended_action: "의무를 쌍방화하거나 불리한 조항을 우선순위대로 조정합니다.",
      basis: "조항별 유불리 판정을 계약 전체로 집계한 결과입니다.",
      confidence: "MEDIUM",
    });
  }

  // Cumulative exposure: strict liability, a duty without end, and uncapped indemnity stack on the same party.
  const strict = byType("strict_liability");
  const endless = clauses.filter((c) => (c.issue_type === "term_survival" || c.issue_type === "obligations") && PERPETUAL.test(text(c)));
  const uncapped = indemnities.filter((c) => UNLIMITED.test(text(c)));
  if (strict.length && endless.length && uncapped.length && !capped) {
    const widen = [...byType("retention"), ...residuals];
    add({
      clause_ids: [...strict, ...endless, ...uncapped, ...widen].map((c) => c.clause_id),
      type: "COMPOUNDED_EXPOSURE",
      burdened_party: "RECEIVING_PARTY",
      description: "무과실 책임, 기한 없는 의무, 한도 없는 배상이 같은 당사자(받는 쪽)에게 겹칩니다." + (widen.length ? " 보관 허용·잔존 지식 조항은 이 책임이 걸리는 정보와 기간을 더 넓힙니다." : ""),
      impact: "한 번의 유출이나 해석 다툼이 기한 없이, 과실 여부와 관계없이, 금액 제한 없는 배상으로 이어질 수 있습니다. 각 조항만 볼 때보다 전체 위험이 큽니다.",
      recommended_action: "세 요소 중 최소 하나를 끊습니다: 책임을 합리적 주의 의무로 바꾸거나, 의무 기간을 정하거나, 배상 한도를 둡니다.",
      basis: "조항별 판정에서 같은 당사자에게 불리한 책임 요소가 셋 이상 동시에 확인되었습니다.",
      confidence: "MEDIUM",
    });
  }

  return out;
}

/** Protections the contract does not contain. Kept apart from clause relations: there is no clause to point at. */
export function missingProvisions(clauses: ClauseAnalysis[], role: Role, clauseOnly: boolean): MissingProvision[] {
  if (clauseOnly) return [];
  const items: { types: string[]; label: string; action: string; impact: Partial<Record<Role, string>>; risk: Partial<Record<Role, RiskLevel>> }[] = [
    {
      types: ["exclusions"],
      label: "비밀정보 예외(공지·기보유·독자 개발 정보)",
      action: "표준 예외 조항을 추가합니다.",
      impact: { receiving: "이미 알던 정보나 공개된 정보까지 비밀정보로 다툴 수 있어 받는 쪽 의무가 넓어집니다.", disclosing: "예외가 없으면 받는 쪽 의무가 넓어집니다. 주는 쪽에는 큰 부담이 아닙니다." },
      risk: { receiving: "HIGH", disclosing: "LOW" },
    },
    { types: ["term_survival"], label: "비밀유지 기간", action: "의무 기간 조항을 추가합니다.", impact: {}, risk: {} },
    { types: ["return_destroy", "retention", "return_archive"], label: "자료 반환·파기", action: "반환·파기 조항을 추가합니다.", impact: {}, risk: {} },
    { types: ["governing_law", "jurisdiction"], label: "준거법·관할", action: "준거법과 분쟁 해결 조항을 추가합니다.", impact: {}, risk: {} },
  ];
  return items
    .filter((item) => !clauses.some((c) => item.types.includes(c.issue_type)))
    .map((item, i) => ({
      finding_id: `m${i + 1}`,
      label: `${item.label} 조항을 찾지 못했습니다.`,
      impact: item.impact[role] ?? "해당 사항이 정해지지 않아 해석 다툼이 생길 수 있습니다.",
      recommended_action: item.action,
      basis: "조항 분류 결과에 해당 유형이 없습니다. 조항 제목이 다르거나 본문이 일부 누락되었을 수 있습니다.",
      risk_level: item.risk[role] ?? "MEDIUM",
      confidence: "LOW" as const,
    }));
}

function negotiationPlan(clauses: ClauseAnalysis[], cross: CrossClauseFinding[], missing: MissingProvision[]): NegotiationItem[] {
  const items: NegotiationItem[] = clauses
    .filter((c) => c.negotiation_tier && c.negotiation_tier !== "ACCEPTABLE" && c.negotiation_priority)
    .map((c) => {
      const k = knowledgeFor(c.issue_type);
      return {
        clause_id: c.clause_id,
        priority: c.negotiation_priority as Priority,
        tier: c.negotiation_tier ?? TIER_OF[c.negotiation_priority as Priority],
        reason: c.negotiation_priority === "P0" ? "서명 후에는 되돌리기 어려운 부담입니다." : c.risk_level === "HIGH" ? "의뢰인에게 불리한 조항입니다." : "조정하면 부담을 줄일 수 있습니다.",
        impact_if_unchanged: k.operational || c.client_view.unfavorable[0] || "조항의 부담이 그대로 남습니다.",
        strategy: k.strategy || "상대방에게 수정 이유를 설명하고 수정 문안을 제시합니다.",
        acceptance_note: { text: k.acceptance || "상대방의 입장을 확인하지 않아 판단할 수 없습니다.", is_estimate: true as const },
      };
    });
  for (const m of missing) {
    if (m.risk_level === "LOW") continue;
    items.push({
      clause_id: null,
      priority: m.risk_level === "HIGH" ? "P1" : "P2",
      tier: "SHOULD_NEGOTIATE",
      reason: m.label,
      impact_if_unchanged: m.impact,
      strategy: m.recommended_action,
      acceptance_note: { text: "통상적인 조항 추가 요청이지만 상대방 입장은 확인되지 않았습니다.", is_estimate: true },
    });
  }
  for (const f of cross) {
    if (!f.negotiation_needed || !["LIABILITY_IMBALANCE", "CONFLICT", "CUMULATIVE_REMEDIES", "COMPOUNDED_EXPOSURE"].includes(f.type)) continue;
    items.push({
      clause_id: f.clause_ids[0] ?? null,
      priority: f.type === "LIABILITY_IMBALANCE" || f.type === "COMPOUNDED_EXPOSURE" ? "P1" : "P2",
      tier: "SHOULD_NEGOTIATE",
      reason: f.description,
      impact_if_unchanged: f.impact,
      strategy: f.recommended_action,
      acceptance_note: { text: "상대방 입장은 확인되지 않았습니다.", is_estimate: true },
    });
  }
  return items.sort((a, b) => PRIORITY_RANK[a.priority] - PRIORITY_RANK[b.priority]);
}

export function inputHash(text: string, role: Role, governingLaw: string | null, purpose: string, engine: AnalysisV2["engine"]): string {
  return sha256Hex(JSON.stringify([text, role, governingLaw, purpose, engine]));
}

export function buildAnalysis(body: ReviewBody, text: string, options: EngineOptions = {}): AnalysisV2 {
  const governingLaw = options.governingLaw ?? null;
  const now = options.now ?? new Date().toISOString();
  const engine = { model_version: body.model, prompt_version: body.promptVersion, ruleset_version: `${body.rulesVersion}+${ENGINE_RULESET_VERSION}`, schema_version: SCHEMA_VERSION };
  const hash = inputHash(text, body.role, governingLaw, body.purpose, engine);
  const version = options.analysisVersion ?? 1;
  const clauses = [...body.findings].sort((a, b) => a.clause_id - b.clause_id).map((f) => clauseOf(f, body, text, governingLaw));
  const cross = crossClauseFindings(clauses, body.role);
  const missing = missingProvisions(clauses, body.role, body.confidentialityOnly);
  const plan = negotiationPlan(clauses, cross, missing);
  const counts = computeSummary(clauses);
  const critical = clauses
    .filter((c) => c.risk_level === "HIGH")
    .sort((a, b) => PRIORITY_RANK[a.negotiation_priority ?? "P3"] - PRIORITY_RANK[b.negotiation_priority ?? "P3"])
    .slice(0, 5)
    .map((c) => `${c.title}: ${c.meaning}`);
  const limitations = [
    "규칙과 일반 NDA 원칙에 따른 검토 보조이며 법률 자문이 아닙니다.",
    "법령·판례를 확인하지 않았습니다. 법률적 근거는 일반 원칙으로만 표시했습니다.",
    "수정 문안은 예시이며 최종 법률 문안이 아닙니다.",
    "상대방 수용 가능성은 추정입니다.",
  ];
  if (!governingLaw) limitations.push("준거법이 확인되지 않아 특정 국가의 법률을 적용하지 않았습니다.");
  if (body.confidentialityOnly) limitations.push("비밀유지 조항만 검토했으므로 누락 조항은 판단하지 않았습니다.");
  if (body.mode === "fallback") limitations.push("AI 호출이 실패해 규칙 판정만 사용했습니다.");
  limitations.push(...body.notices);
  return {
    analysis_id: options.analysisId ?? `an_${hash.slice(0, 12)}_v${version}`,
    document_id: options.documentId ?? body.docHash,
    analysis_version: version,
    review_context: {
      reviewing_party: PARTY_OF_ROLE[body.role],
      counterparty: body.role === "receiving" ? "DISCLOSING_PARTY" : body.role === "disclosing" ? "RECEIVING_PARTY" : "MUTUAL",
      governing_law: governingLaw,
      purpose: body.purpose,
      service_mode: options.serviceMode ?? "SAAS",
    },
    engine,
    summary: { ...counts, critical_findings: critical },
    clauses,
    cross_clause_findings: cross,
    missing_provisions: missing,
    negotiation_plan: plan,
    pre_signing_checks: [
      ...clauses.filter((c) => c.negotiation_tier === "MUST_FIX").map((c) => c.title),
      ...missing.filter((m) => m.risk_level === "HIGH").map((m) => m.label),
      ...cross.filter((f) => f.type === "COMPOUNDED_EXPOSURE" && f.negotiation_needed).map((f) => f.description),
    ],
    limitations: [...new Set(limitations)],
    human_review: { status: "NOT_REVIEWED", reviewer: null, reviewed_at: null },
    audit: { created_at: now, completed_at: now, input_hash: hash, document_hash: body.docHash, extraction_version: EXTRACTION_VERSION },
  };
}

/** Copy for storage: no original text is persisted (project no-store rule). Positions are kept. */
export function redactForStorage(analysis: AnalysisV2): AnalysisV2 {
  return {
    ...analysis,
    clauses: analysis.clauses.map((c) => ({ ...c, source_text: null, source_references: c.source_references.map((r) => ({ ...r, quote: "" })) })),
    cross_clause_findings: analysis.cross_clause_findings.map((f) => ({ ...f, evidence: f.evidence.map((e) => ({ ...e, quote: null })) })),
  };
}
