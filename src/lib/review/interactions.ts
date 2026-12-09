import type { Color, Finding, FindingInteraction, Role } from "../types";
import { levelFields } from "./level";

const SEVERITY: Record<Color, number> = { review: 0, green: 1, yellow: 2, red: 3 };
const PERPETUAL = /in perpetuity|indefinitely|without time limit|무기한/i;

type Clause = { id: number; number: string; text: string };

const label = (c: Clause) => c.number || `조항 ${c.id}`;
const list = (items: Clause[]) => items.map(label).join("·");

/**
 * Clause interaction pass. A clause is judged in the context of the whole contract:
 * an exception can weaken another clause's protection, and a permission can carry burdens other clauses attach to it.
 * The pass only raises a colour (never lowers one) and records why on both clauses.
 */
export function applyInteractions(findings: Finding[], clauses: Clause[]): Finding[] {
  const byId = new Map(clauses.map((c) => [c.id, c]));
  const of = (type: string) => findings.filter((f) => f.issue_type === type);
  const clause = (f: Finding) => byId.get(f.clause_id) ?? { id: f.clause_id, number: "", text: f.quote };
  const out = new Map(findings.map((f) => [f.clause_id, { ...f, colors: { ...f.colors }, interactions: [...(f.interactions ?? [])] }]));
  const note = (f: Finding, x: FindingInteraction, raiseTo?: Color) => {
    const target = out.get(f.clause_id);
    if (!target || target.colors[x.for_party] === "review") return;
    let raised = false;
    if (raiseTo && SEVERITY[raiseTo] > SEVERITY[target.colors[x.for_party]]) {
      target.colors[x.for_party] = raiseTo;
      raised = true;
    }
    target.interactions.push({ ...x, raised });
  };

  const strict = of("strict_liability");
  const indemnity = of("indemnity").filter((f) => /without limit|all losses|any and all|한도 없이/i.test(clause(f).text));
  const perpetual = findings.filter((f) => (f.issue_type === "term_survival" || f.issue_type === "obligations") && PERPETUAL.test(clause(f).text));
  const exposure = [...strict, ...indemnity];

  // Residual knowledge x definition / obligations.
  const residuals = of("residuals");
  const duties = [...of("scope"), ...of("definition"), ...of("obligations")];
  for (const r of residuals) {
    if (duties.length) {
      for (const d of duties) {
        note(d, {
          clause_ids: [r.clause_id],
          for_party: "disclosing",
          tone: "unfavorable",
          effect: `${label(clause(r))}의 잔존 지식 예외 때문에 이 조항이 넓게 정한 보호 범위가 실제로는 받는 쪽 직원의 기억에 남은 정보만큼 줄어듭니다.`,
          raised: false,
          source: "rules",
        });
      }
      note(r, {
        clause_ids: duties.map((d) => d.clause_id),
        for_party: "disclosing",
        tone: "unfavorable",
        effect: `${list(duties.map(clause))}의 넓은 비밀정보 정의를 이 예외가 우회합니다. 표시 여부와 관계없이 보호하기로 한 정보도 기억에 남으면 자유롭게 쓰일 수 있습니다.`,
        raised: false,
        source: "rules",
      });
    }
    if (exposure.length) {
      note(
        r,
        {
          clause_ids: exposure.map((f) => f.clause_id),
          for_party: "receiving",
          tone: "unfavorable",
          effect: `'unaided memory'의 경계가 정해져 있지 않습니다. ${list(exposure.map(clause))}의 무과실 책임·한도 없는 배상과 겹치면, 받는 쪽이 잔존 지식이라고 보고 쓴 정보를 주는 쪽이 비밀정보 사용으로 다투고 손해 전부를 청구할 수 있습니다. 유리해 보이는 예외가 분쟁의 출발점이 될 수 있습니다.`,
          raised: true,
          source: "rules",
          tiers: {
            minimum: { text_en: "\"Unaided memory\" means information retained without intentional memorization and without reference to any document or record of Confidential Information.", change: "기억 범위를 정의합니다.", protects: "받는 쪽의 잔존 지식 사용 범위", burden: "LOW" },
            recommended: { text_en: "\"Unaided memory\" means information retained without intentional memorization or reference to any record. Use of such information shall not by itself constitute a breach of Article [ ] or give rise to indemnity under Article [ ].", change: "기억 범위를 정의하고, 그 사용이 책임·배상 조항으로 이어지지 않게 합니다.", protects: "받는 쪽의 책임 범위", burden: "MEDIUM" },
            strong: { text_en: "The Disclosing Party bears the burden of proving that information used by the Receiving Party was not retained in unaided memory, and Articles [ ] and [ ] shall not apply to such use.", change: "입증 책임을 주는 쪽에 두고 책임 조항 적용을 배제합니다.", protects: "받는 쪽의 분쟁 부담", burden: "HIGH" },
          },
        },
        "yellow",
      );
    }
  }

  // Retention without return/destroy duty x perpetual duty / strict liability / unlimited indemnity.
  for (const k of of("retention")) {
    const tied = [...perpetual, ...exposure];
    if (tied.length) {
      note(
        k,
        {
          clause_ids: tied.map((f) => f.clause_id),
          for_party: "receiving",
          tone: "unfavorable",
          effect: `반환·파기 부담이 없는 것은 편하지만, 보관한 사본은 ${list(tied.map(clause))}에 따라 기한 없는 비밀유지 의무, 무과실 책임, 한도 없는 배상의 대상으로 계속 남습니다. 사본을 오래 가질수록 관리 비용과 유출 책임이 쌓입니다.`,
          raised: true,
          source: "rules",
          tiers: {
            minimum: { text_en: "The Receiving Party may return or destroy Confidential Information at any time, and shall have no further obligation for copies so returned or destroyed.", change: "언제든 반환·파기로 의무에서 벗어날 수 있게 합니다.", protects: "받는 쪽의 장기 관리 부담", burden: "LOW" },
            recommended: { text_en: "Upon termination or written request, the Receiving Party shall return or destroy Confidential Information, except one archival copy kept for legal compliance, which shall remain confidential for [ ] years.", change: "종료 시 반환·파기하고 보관 사본의 의무 기간을 정합니다.", protects: "받는 쪽의 책임 기간", burden: "MEDIUM" },
            strong: { text_en: "Upon termination, the Receiving Party shall destroy all Confidential Information and certify destruction in writing, after which the obligations of this Agreement shall apply only for [ ] years.", change: "종료 시 파기·확인으로 의무를 마무리하고 기간을 둡니다.", protects: "받는 쪽의 종료 후 부담", burden: "HIGH" },
          },
        },
        "yellow",
      );
    }
    if (perpetual.length) {
      note(k, {
        clause_ids: perpetual.map((f) => f.clause_id),
        for_party: "disclosing",
        tone: "favorable",
        effect: `${list(perpetual.map(clause))}에 따라 보관 사본에도 비밀유지 의무가 기한 없이 계속되어 위험이 일부 줄어듭니다. 다만 자료를 회수할 권리와 보관 현황을 확인할 수단은 없습니다.`,
        raised: false,
        source: "rules",
      });
    }
  }

  return findings.map((f) => {
    const next = out.get(f.clause_id);
    if (!next || !next.interactions.length) return f;
    const raised = (["receiving", "disclosing", "mutual"] as Role[]).some((r) => next.colors[r] !== f.colors[r]);
    return raised ? { ...next } : { ...f, interactions: next.interactions };
  });
}

/** Re-derive level fields after a colour change. */
export function relevel(finding: Finding, role: Role): Finding {
  const color = finding.colors[role];
  const raised = finding.interactions?.some((x) => x.raised && x.for_party === role);
  const checks = finding.checks.length || !raised ? finding.checks : ["이 조항과 함께 적용되는 다른 조항의 의무 기간·책임 범위를 확인할 수 있습니다."];
  const fields = levelFields(color, finding.suggestion, checks);
  return { ...finding, color, suggestion: fields.suggestion, checks: fields.checks };
}
