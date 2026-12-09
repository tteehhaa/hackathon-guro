"use client";

import { useState } from "react";
import type { AnalysisV2, ClauseAnalysis, DeferralReason, ReviewingParty } from "@/lib/analysis/schema";

export const PARTY: Record<ReviewingParty, string> = { RECEIVING_PARTY: "받는 쪽", DISCLOSING_PARTY: "주는 쪽", MUTUAL: "쌍방" };
const REASON: Record<DeferralReason, string> = {
  GOVERNING_LAW_UNKNOWN: "준거법 미확인",
  CONTRACT_INCOMPLETE: "계약 일부 누락",
  DEFINITION_MISSING: "정의 조항 누락",
  INSUFFICIENT_FACTS: "사실관계 부족",
  EXTERNAL_LAW_CHECK_REQUIRED: "외부 법령 확인 필요",
  TEXT_EXTRACTION_ERROR: "원문 추출 오류",
  LEGAL_EXPERT_REQUIRED: "법률전문가 확인 필요",
  NO_RULE_MATCHED: "분류 규칙 없음",
};
const BADGE: Record<string, string> = {
  P0: "bg-[var(--sig-red)] text-white",
  P1: "bg-[var(--sig-red-soft)] text-[var(--sig-red)] border border-[var(--sig-red-line)]",
  P2: "bg-[var(--sig-yellow-soft)] text-[var(--sig-yellow)] border border-[var(--sig-yellow-line)]",
  P3: "bg-[var(--sig-green-soft)] text-[var(--sig-green)] border border-[var(--sig-green-line)]",
};

export function PriorityBadge({ p }: { p: string }) {
  return <span className={`inline-flex items-center rounded-full px-2 py-0.5 text-[11px] font-semibold ${BADGE[p] ?? ""}`}>{PRIORITY[p]}</span>;
}

const PRIORITY: Record<string, string> = { P0: "P0 서명 전 해결", P1: "P1 적극 수정 요구", P2: "P2 협상 가능", P3: "P3 수용 가능" };
const CROSS: Record<string, string> = {
  CONFLICT: "조항 충돌",
  DUPLICATE_DIFFERENT_TERMS: "중복 규정",
  LIMITS_OTHER_CLAUSE: "다른 조항 제한",
  DEFINITION_MISMATCH: "정의 불일치",
  RIGHTS_OBLIGATIONS_ASYMMETRY: "권리·의무 비대칭",
  LIABILITY_IMBALANCE: "책임 불균형",
  TERM_INCONSISTENCY: "기간 불일치",
  EXCEPTION_OVERRIDES: "예외가 본문 약화",
  MISSING_PROTECTION: "누락 조항",
};

function Section({ title, children, open = false }: { title: string; children: React.ReactNode; open?: boolean }) {
  return (
    <details open={open} className="mt-3 rounded-[14px] border border-line bg-surface p-4 shadow-sm">
      <summary className="cursor-pointer text-sm font-semibold">{title}</summary>
      <div className="mt-2 space-y-2 text-sm leading-6">{children}</div>
    </details>
  );
}

const TIER_LABEL = { minimum: "최소 수정", recommended: "권장 수정", strong_protection: "강한 보호" } as const;
const BURDEN: Record<string, string> = { LOW: "협상 부담 낮음", MEDIUM: "협상 부담 보통", HIGH: "협상 부담 높음" };
const JUDGMENT: Record<string, { label: string; cls: string }> = {
  CONFIRMED: { label: "판단 확정", cls: "border-[var(--sig-green-line)] text-[var(--sig-green)]" },
  PARTIAL: { label: "제한적 판단", cls: "border-[var(--sig-yellow-line)] text-[var(--sig-yellow)]" },
  HOLD: { label: "판단 보류", cls: "border-dashed border-[var(--sig-grey-line)] text-[var(--sig-grey)]" },
};
export const NEGOTIATION: Record<string, { label: string; cls: string }> = {
  MUST_FIX: { label: "서명 전 수정 (MUST FIX)", cls: "bg-[var(--sig-red)] text-white" },
  SHOULD_NEGOTIATE: { label: "협상 권장 (SHOULD NEGOTIATE)", cls: "border border-[var(--sig-yellow-line)] bg-[var(--sig-yellow-soft)] text-[var(--sig-yellow)]" },
  ACCEPTABLE: { label: "수용 가능 (ACCEPTABLE)", cls: "border border-[var(--sig-green-line)] bg-[var(--sig-green-soft)] text-[var(--sig-green)]" },
};
const DIM: Record<string, string> = { operations: "업무 부담", cost: "비용·손해", security: "정보 관리·보안", business: "사업 제약", dispute: "분쟁 가능성", leverage: "협상력·거래 관계" };

export function RevisionTabs({ c }: { c: ClauseAnalysis }) {
  const tiers = (Object.keys(TIER_LABEL) as (keyof typeof TIER_LABEL)[]).filter((key) => c.recommendations[key]);
  const [tab, setTab] = useState<keyof typeof TIER_LABEL>(tiers.includes("recommended") ? "recommended" : tiers[0] ?? "recommended");
  const t = c.recommendations[tab];
  if (!tiers.length || !t) return null;
  return (
    <div className="rounded-[12px] border border-line bg-surface p-3 shadow-sm">
      <div className="flex flex-wrap gap-1" role="tablist" aria-label="수정안">
        {tiers.map((key, i) => (
          <button key={key} type="button" role="tab" aria-selected={tab === key} onClick={() => setTab(key)} className={`rounded-full px-3 py-1 text-xs ${tab === key ? "bg-accent font-semibold text-white" : "border border-line"}`}>
            {tiers.length > 1 ? `${i + 1}. ` : ""}{TIER_LABEL[key]}
          </button>
        ))}
      </div>
      <p className="mt-2 rounded-[8px] bg-[var(--bg)] p-2 font-mono text-xs leading-5">{t.text_en}</p>
      <dl className="mt-2 grid grid-cols-[72px_1fr] gap-x-2 gap-y-1 text-xs">
        <dt className="text-muted">수정 목적</dt><dd>{t.purpose}</dd>
        <dt className="text-muted">기대 효과</dt><dd>{t.effect}</dd>
        <dt className="text-muted">거절 가능성</dt><dd>{t.rejection_reason} <span className="text-muted">(추정)</span></dd>
      </dl>
      <p className="mt-1 text-xs"><span className="font-medium">{BURDEN[t.negotiation_burden]}</span> · 최종 법률 문안 아님</p>
    </div>
  );
}

function Points({ title, items }: { title: string; items: string[] }) {
  return (
    <div>
      <p className="text-[12px] font-medium">{title}</p>
      {items.length ? <ul className="list-disc pl-4">{items.map((t) => <li key={t}>{t}</li>)}</ul> : <p className="text-muted">없음</p>}
    </div>
  );
}

/** 2.0 details shown inside an expanded clause card. */
export function ClauseDetail({ c, role }: { c: ClauseAnalysis; role: "receiving" | "disclosing" | "mutual" }) {
  const judgment = JUDGMENT[c.judgment_status];
  const tier = c.negotiation_tier ? NEGOTIATION[c.negotiation_tier] : null;
  const ours = role === "disclosing" ? c.party_views.disclosing : c.party_views.receiving;
  const theirs = role === "disclosing" ? c.party_views.receiving : c.party_views.disclosing;
  return (
    <div className="space-y-2">
      <p className="flex flex-wrap items-center gap-1.5 text-[12px]">
        {tier ? <span className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${tier.cls}`}>{tier.label}</span> : null}
        {judgment ? <span className={`rounded-full border px-2 py-0.5 text-[11px] font-semibold ${judgment.cls}`}>{judgment.label}</span> : null}
        <span className="text-muted">신뢰도 {c.confidence}</span>
      </p>
      {c.status_reason ? <p className="text-[12px] text-muted">{c.status_reason}{c.deferral_reasons.length ? ` (${c.deferral_reasons.map((r) => REASON[r]).join(", ")})` : ""}</p> : null}
      {c.priority_reason ? <p className="text-[12px]"><span className="font-medium">우선순위 이유</span> {c.priority_reason}</p> : null}
      <p>{c.meaning}</p>
      {c.rights.length || c.obligations.length ? (
        <p className="text-[12px] text-muted">{c.rights.length ? `권리: ${c.rights.join(" / ")}` : ""}{c.rights.length && c.obligations.length ? " · " : ""}{c.obligations.length ? `의무: ${c.obligations.join(" / ")}` : ""}</p>
      ) : null}
      {role === "mutual" ? (
        <div className="grid gap-2 sm:grid-cols-2">
          <div className="rounded-[8px] border border-line p-2"><p className="text-[12px] font-semibold">받는 쪽</p><Points title="유리한 점" items={c.party_views.receiving.favorable} /><Points title="불리한 점" items={c.party_views.receiving.unfavorable} /></div>
          <div className="rounded-[8px] border border-line p-2"><p className="text-[12px] font-semibold">주는 쪽</p><Points title="유리한 점" items={c.party_views.disclosing.favorable} /><Points title="불리한 점" items={c.party_views.disclosing.unfavorable} /></div>
        </div>
      ) : (
        <div className="grid gap-2 sm:grid-cols-2">
          <div className="rounded-[8px] border border-line p-2"><p className="text-[12px] font-semibold">우리 ({role === "receiving" ? "받는 쪽" : "주는 쪽"})</p><Points title="유리한 점" items={ours.favorable} /><Points title="불리한 점" items={ours.unfavorable} /></div>
          <div className="rounded-[8px] border border-line p-2"><p className="text-[12px] font-semibold">상대방</p><Points title="유리한 점" items={theirs.favorable} /><Points title="불리한 점" items={theirs.unfavorable} /></div>
        </div>
      )}
      {c.legal_basis.length ? (
        <div>
          <p className="text-[12px] font-semibold">법적 근거</p>
          {c.legal_basis.map((b) => (
            <div key={`l${b.statement}`} className="mt-1">
              <p>
                <span className={`mr-1 rounded-full border px-1.5 text-[10px] ${b.verification === "CHECK_REQUIRED" ? "border-[var(--sig-red-line)] text-[var(--sig-red)]" : "border-line text-muted"}`}>
                  {b.verification === "CHECK_REQUIRED" ? "근거 확인 필요" : b.verification === "SOURCED" ? "출처 확인" : "일반 원칙"}
                </span>
                {b.statement}
              </p>
              {b.application ? <p className="text-[12px] text-muted">적용: {b.application}</p> : null}
              {b.uncertainty ? <p className="text-[12px] text-muted">불확실성: {b.uncertainty}</p> : null}
            </div>
          ))}
        </div>
      ) : null}
      {c.commercial_basis.length ? (
        <div>
          <p className="text-[12px] font-semibold">상업적 근거</p>
          {c.commercial_basis.map((b) => <p key={`c${b.statement}`}><span className="text-[12px] text-muted">{b.dimension ? DIM[b.dimension] : "사업"}</span> {b.statement}</p>)}
        </div>
      ) : null}
      {c.source_references.length ? <p className="text-[12px] text-muted">근거 원문: {c.source_references.map((r) => `"${r.quote}"`).join(" · ")}</p> : null}
      <RevisionTabs c={c} />
    </div>
  );
}

export function AnalysisBrief({ analysis: a, onPick }: { analysis: AnalysisV2; onPick: (clauseId: string) => void }) {
  const deferred = a.clauses.filter((c) => c.review_status === "DEFERRED" || c.review_status === "UNANALYZABLE");
  const facts = [...new Set(a.clauses.flatMap((c) => c.missing_information))];
  const short = (id: string) => a.clauses.find((c) => c.clause_id === id)?.title.split(" ").slice(0, 2).join(" ") ?? id;
  return (
    <section className="mt-6" aria-label="계약 전체 분석">
      <h2 className="text-lg font-semibold">계약 전체 분석</h2>
      <p className="text-xs text-muted">엔진 {a.engine.ruleset_version} / 스키마 {a.engine.schema_version}</p>
      <Section title={`조항 간 충돌·누락 (${a.cross_clause_findings.length})`} open>
        {a.cross_clause_findings.length === 0 ? <p>조항 간 충돌이나 누락을 찾지 못했습니다.</p> : null}
        {a.cross_clause_findings.map((f) => (
          <div key={f.finding_id} className="border-t border-line pt-2">
            <p className="font-semibold">{CROSS[f.type] ?? f.type}</p>
            {f.clause_ids.length ? (
              <p className="flex flex-wrap gap-1">
                {f.clause_ids.map((id) => (
                  <button key={id} type="button" className="rounded-[6px] border border-line px-2 py-0.5 text-xs underline" onClick={() => onPick(id)}>{short(id)}</button>
                ))}
              </p>
            ) : null}
            <p>{f.description}</p>
            <p className="text-muted">영향: {f.impact} 조치: {f.recommended_action}</p>
          </div>
        ))}
      </Section>
      <Section title={`협상 우선순위 (${a.negotiation_plan.length})`}>
        {a.negotiation_plan.length === 0 ? <p>협상이 필요한 항목이 없습니다.</p> : null}
        {a.negotiation_plan.map((n, i) => (
          <p key={`${n.priority}${i}`}>
            <PriorityBadge p={n.priority} /> {n.clause_id ? short(n.clause_id) : "계약 전체"}: {n.strategy} <span className="text-muted">(추정: {n.acceptance_note.text})</span>
          </p>
        ))}
      </Section>
      <Section title="판단 보류 · 한계">
        {deferred.length ? deferred.map((c) => <p key={c.clause_id}>{c.title}: {c.deferral_reasons.map((r) => REASON[r]).join(", ")}</p>) : <p>판단 보류 조항이 없습니다.</p>}
        {facts.map((t) => <p key={t} className="text-muted">확인 필요: {t}</p>)}
        {a.limitations.map((t) => <p key={t} className="text-muted">- {t}</p>)}
      </Section>
    </section>
  );
}
