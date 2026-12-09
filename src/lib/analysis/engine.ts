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
  type CrossClauseFinding,
  type DeferralReason,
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

function generalBasis(statement: string, confidence: Basis["confidence"]): Basis[] {
  return statement ? [{ statement, confidence, source: null, general_principle: true }] : [];
}

function revision(tier: { text_en: string; change: string; protects: string; burden: Revision["negotiation_burden"] } | undefined, reason: string): Revision | null {
  if (!tier) return null;
  return { text_en: tier.text_en, reason, change_from_original: tier.change, protects: tier.protects, negotiation_burden: tier.burden, not_final_legal_text: true };
}

function priorityFor(risk: RiskLevel | null, critical: boolean): Priority | null {
  if (risk === "HIGH") return critical ? "P0" : "P1";
  if (risk === "MEDIUM") return "P2";
  if (risk === "LOW") return "P3";
  return null;
}

function statusFor(finding: Finding, risk: RiskLevel | null, governingLaw: string | null): { status: ReviewStatus; reasons: DeferralReason[] } {
  if (finding.issue_type === "other" && finding.color === "review") {
    return { status: "DEFERRED", reasons: finding.source === "ai" ? ["LEGAL_EXPERT_REQUIRED"] : ["NO_RULE_MATCHED", "LEGAL_EXPERT_REQUIRED"] };
  }
  if (risk === null) return { status: "DEFERRED", reasons: ["INSUFFICIENT_FACTS"] };
  const reasons: DeferralReason[] = [];
  if (finding.source === "ai" || finding.confidence === "low") reasons.push("LEGAL_EXPERT_REQUIRED");
  if (!governingLaw && risk !== "LOW") reasons.push("GOVERNING_LAW_UNKNOWN");
  return { status: reasons.length ? "REVIEW_REQUIRED" : "CONFIRMED", reasons };
}

function clauseOf(finding: Finding, body: ReviewBody, text: string, governingLaw: string | null): ClauseAnalysis {
  const chunk = body.chunks.find((item) => item.id === finding.clause_id);
  const role = body.role;
  const k = knowledgeFor(finding.issue_type);
  const color = finding.colors[role];
  const risk = RISK_OF[color];
  const receiving = position(finding.colors.receiving, finding.colors.disclosing);
  const disclosing = position(finding.colors.disclosing, finding.colors.receiving);
  const both = ["UNFAVORABLE", "SOMEWHAT_UNFAVORABLE"].includes(receiving) && ["UNFAVORABLE", "SOMEWHAT_UNFAVORABLE"].includes(disclosing);
  const customary = finding.colors.receiving === "green" && finding.colors.disclosing === "green";
  const { status, reasons } = statusFor(finding, risk, governingLaw);
  const self = role === "mutual" ? null : role === "receiving" ? receiving : disclosing;

  const favorable: string[] = [];
  const unfavorable: string[] = [];
  if (self === "FAVORABLE") favorable.push(`상대방에게 부담이 되는 조항으로, 의뢰인에게는 유리하게 작용합니다. (${finding.issue})`);
  if (self === "NEUTRAL" || (role === "mutual" && customary)) favorable.push("양측에 통상적인 조항입니다.");
  if (risk === "HIGH" || risk === "MEDIUM") unfavorable.push(k.operational || finding.reason);
  if (both) unfavorable.push("양측 모두에게 부담이 될 수 있습니다.");

  const protects = k.protects;
  const offer = (risk === "HIGH" || risk === "MEDIUM") && k.tiers && (role === "mutual" || protects === role);
  const aiDraft = !offer && risk === "HIGH" && finding.suggestion
    ? { text_en: finding.suggestion, change: "검토 결과의 수정 예시입니다.", protects: finding.issue, burden: "MEDIUM" as const }
    : undefined;

  const missing: string[] = [];
  if (!governingLaw && risk !== "LOW") missing.push("준거법이 확인되지 않아 법적 효력은 판단하지 않았습니다.");
  if (status === "DEFERRED") missing.push("조항의 실제 운영 방식과 당사자 의사를 확인해야 합니다.");

  const start = chunk?.start ?? finding.quote_span?.start ?? null;
  const end = chunk?.end ?? finding.quote_span?.end ?? null;
  return {
    clause_id: chunk?.stableId ?? `clause-${finding.clause_id}`,
    title: chunk ? [chunk.number, chunk.heading].filter(Boolean).join(" ") || `조항 ${finding.clause_id}` : `조항 ${finding.clause_id}`,
    source_text: start !== null && end !== null && text ? text.slice(start, end) : finding.quote || null,
    position: { page: null, start_offset: start, end_offset: end },
    meaning: k.meaning === knowledgeFor("other").meaning ? finding.reason : k.meaning,
    issue_type: finding.issue_type,
    obligations: k.obligations,
    rights: k.rights,
    restrictions: k.restrictions,
    exceptions: k.exceptions,
    party_assessment: { receiving_party: receiving, disclosing_party: disclosing, both_unfavorable: both, customary },
    client_view: { favorable, unfavorable },
    risk_level: status === "DEFERRED" ? null : risk,
    negotiation_priority: status === "DEFERRED" ? null : priorityFor(risk, Boolean(k.critical)),
    review_status: status,
    deferral_reasons: reasons,
    legal_basis: risk === "HIGH" || risk === "MEDIUM" ? generalBasis(k.legal, governingLaw ? "MEDIUM" : "LOW") : [],
    commercial_basis: risk === "HIGH" || risk === "MEDIUM" ? generalBasis(k.commercial, "MEDIUM") : [],
    operational_impact: risk === "HIGH" || risk === "MEDIUM" ? k.operational || null : null,
    reasoning: [finding.reason, ...finding.checks].filter(Boolean),
    recommendations: offer && k.tiers
      ? {
          minimum: revision(k.tiers.minimum, "기존 구조를 유지하며 가장 작은 변경으로 위험을 줄입니다."),
          recommended: revision(k.tiers.recommended, "의뢰인의 이익을 합리적으로 보호합니다."),
          strong_protection: revision(k.tiers.strong, "의뢰인에게 가장 유리한 방향입니다. 상대방의 반대가 예상됩니다."),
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

/** Contract-level structure analysis. Flags effects, not shared vocabulary. */
export function crossClauseFindings(clauses: ClauseAnalysis[], role: Role, clauseOnly: boolean): CrossClauseFinding[] {
  const out: CrossClauseFinding[] = [];
  const byType = (type: string) => clauses.filter((c) => c.issue_type === type);
  const text = (c: ClauseAnalysis) => c.source_text ?? "";
  const add = (f: Omit<CrossClauseFinding, "finding_id">) => out.push({ ...f, finding_id: `x${out.length + 1}` });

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
      description: "잔존 지식 예외가 비밀유지 의무 본문의 범위를 크게 줄일 수 있습니다.",
      impact: "기억에 남은 정보라는 이유로 비밀정보 사용이 허용될 수 있습니다.",
      recommended_action: "잔존 지식에서 영업비밀·문서를 제외하거나 조항을 삭제합니다.",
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

  const hurtsReceiving = clauses.filter((c) => c.party_assessment.receiving_party === "UNFAVORABLE");
  const hurtsDisclosing = clauses.filter((c) => c.party_assessment.disclosing_party === "UNFAVORABLE");
  const [heavy, light, side] = hurtsReceiving.length >= hurtsDisclosing.length ? [hurtsReceiving, hurtsDisclosing, "받는 쪽"] : [hurtsDisclosing, hurtsReceiving, "주는 쪽"];
  if (heavy.length >= 2 && light.length === 0) {
    add({
      clause_ids: heavy.map((c) => c.clause_id),
      type: "RIGHTS_OBLIGATIONS_ASYMMETRY",
      description: `불리한 조항이 ${side}에만 ${heavy.length}개 몰려 있습니다.`,
      impact: "계약 전체의 권리·의무가 한쪽으로 기울어 있습니다.",
      recommended_action: "의무를 쌍방화하거나 불리한 조항을 우선순위대로 조정합니다.",
      basis: "조항별 유불리 판정을 계약 전체로 집계한 결과입니다.",
      confidence: "MEDIUM",
    });
  }

  if (!clauseOnly) {
    const missing: { types: string[]; label: string; action: string }[] = [
      { types: ["exclusions"], label: "비밀정보 예외(공지·기보유·독자 개발 정보)", action: "표준 예외 조항을 추가합니다." },
      { types: ["term_survival"], label: "비밀유지 기간", action: "의무 기간 조항을 추가합니다." },
      { types: ["return_destroy", "retention", "return_archive"], label: "자료 반환·파기", action: "반환·파기 조항을 추가합니다." },
      { types: ["governing_law", "jurisdiction"], label: "준거법·관할", action: "준거법과 분쟁 해결 조항을 추가합니다." },
    ];
    for (const item of missing) {
      if (clauses.some((c) => item.types.includes(c.issue_type))) continue;
      add({
        clause_ids: [],
        type: "MISSING_PROTECTION",
        description: `${item.label} 조항을 찾지 못했습니다.`,
        impact: role === "disclosing" && item.types[0] === "exclusions" ? "예외가 없으면 받는 쪽 의무가 넓어집니다. 주는 쪽에는 큰 부담이 아닐 수 있습니다." : "해당 사항이 정해지지 않아 해석 다툼이 생길 수 있습니다.",
        recommended_action: item.action,
        basis: "조항 분류 결과에 해당 유형이 없습니다. 조항 제목이 다르거나 본문이 일부 누락되었을 수 있습니다.",
        confidence: "LOW",
      });
    }
  }
  return out;
}

function negotiationPlan(clauses: ClauseAnalysis[], cross: CrossClauseFinding[]): NegotiationItem[] {
  const items: NegotiationItem[] = clauses
    .filter((c) => c.negotiation_priority && c.negotiation_priority !== "P3")
    .map((c) => {
      const k = knowledgeFor(c.issue_type);
      return {
        clause_id: c.clause_id,
        priority: c.negotiation_priority as Priority,
        reason: c.negotiation_priority === "P0" ? "서명 후에는 되돌리기 어려운 부담입니다." : c.risk_level === "HIGH" ? "의뢰인에게 불리한 조항입니다." : "조정하면 부담을 줄일 수 있습니다.",
        impact_if_unchanged: k.operational || c.client_view.unfavorable[0] || "조항의 부담이 그대로 남습니다.",
        strategy: k.strategy || "상대방에게 수정 이유를 설명하고 수정 문안을 제시합니다.",
        acceptance_note: { text: k.acceptance || "상대방의 입장을 확인하지 않아 판단할 수 없습니다.", is_estimate: true as const },
      };
    });
  for (const f of cross) {
    if (f.type !== "MISSING_PROTECTION" && f.type !== "LIABILITY_IMBALANCE") continue;
    items.push({
      clause_id: f.clause_ids[0] ?? null,
      priority: f.type === "LIABILITY_IMBALANCE" ? "P1" : "P2",
      reason: f.description,
      impact_if_unchanged: f.impact,
      strategy: f.recommended_action,
      acceptance_note: { text: "통상적인 조항 추가 요청이지만 상대방 입장은 확인되지 않았습니다.", is_estimate: true },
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
  const cross = crossClauseFindings(clauses, body.role, body.confidentialityOnly);
  const plan = negotiationPlan(clauses, cross);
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
    negotiation_plan: plan,
    pre_signing_checks: [
      ...plan.filter((p) => p.priority === "P0").map((p) => clauses.find((c) => c.clause_id === p.clause_id)?.title ?? p.reason),
      ...cross.filter((f) => f.type === "MISSING_PROTECTION").map((f) => f.description),
    ],
    limitations: [...new Set(limitations)],
    human_review: { status: "NOT_REVIEWED", reviewer: null, reviewed_at: null },
    audit: { created_at: now, completed_at: now, input_hash: hash, document_hash: body.docHash, extraction_version: EXTRACTION_VERSION },
  };
}

/** Copy for storage: no original text is persisted (project no-store rule). Positions are kept. */
export function redactForStorage(analysis: AnalysisV2): AnalysisV2 {
  return { ...analysis, clauses: analysis.clauses.map((c) => ({ ...c, source_text: null })) };
}
