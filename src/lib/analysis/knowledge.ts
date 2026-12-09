/**
 * General NDA drafting knowledge per issue type.
 * Written from general NDA principles only. No statute, case or official source is cited,
 * so every legal basis here is a general principle with no source (see schema validator).
 * Revision drafts are illustrative and not final legal wording.
 */

type Tier = { text_en: string; change: string; protects: string; burden: "LOW" | "MEDIUM" | "HIGH" };

export type IssueKnowledge = {
  meaning: string;
  obligations: string[];
  rights: string[];
  restrictions: string[];
  exceptions: string[];
  legal: string;
  commercial: string;
  operational: string;
  strategy: string;
  acceptance: string;
  /** Raises priority to P0 when the reviewing party is hurt (cannot be fixed after signing in practice). */
  critical?: boolean;
  /** Who the 3-tier drafts protect. Drafts are only offered to that side. */
  protects?: "receiving" | "disclosing";
  tiers?: { minimum: Tier; recommended: Tier; strong: Tier };
};

const DEFAULT: IssueKnowledge = {
  meaning: "규칙으로 분류되지 않은 조항입니다.",
  obligations: [],
  rights: [],
  restrictions: [],
  exceptions: [],
  legal: "",
  commercial: "",
  operational: "",
  strategy: "",
  acceptance: "",
};

export const KNOWLEDGE: Record<string, IssueKnowledge> = {
  term_survival: {
    ...DEFAULT,
    meaning: "비밀유지 의무가 언제까지 이어지는지 정하는 조항입니다.",
    obligations: ["정한 기간 동안 비밀유지 의무를 집니다."],
    restrictions: ["기간 중 비밀정보의 사용·공개가 제한됩니다."],
    legal: "일반적인 NDA 실무에서는 의무 기간을 정하고, 영업비밀만 더 길게 보호하는 방식이 흔합니다. 기간 없는 의무의 효력은 준거법에 따라 달라질 수 있습니다.",
    commercial: "종료 시점이 없으면 관리 비용과 위반 위험이 계속 남습니다.",
    operational: "받은 자료를 무기한 별도로 관리해야 합니다.",
    strategy: "일반 정보는 정한 기간, 영업비밀은 별도 기간으로 나누어 제안합니다.",
    acceptance: "기간을 정하는 제안은 흔한 요청이어서 받아들여질 가능성이 있다고 추정합니다.",
    critical: true,
    protects: "receiving",
    tiers: {
      minimum: { text_en: "The obligations under this Agreement shall continue for five (5) years from the date of each disclosure.", change: "무기한 의무에 종료 시점을 넣습니다.", protects: "의무 종료 시점", burden: "LOW" },
      recommended: { text_en: "The obligations under this Agreement shall continue for three (3) years from the date of each disclosure, except that obligations regarding trade secrets shall continue for so long as such information remains a trade secret under applicable law.", change: "일반 정보와 영업비밀의 기간을 나눕니다.", protects: "일반 정보의 의무 기간 단축", burden: "MEDIUM" },
      strong: { text_en: "The obligations under this Agreement shall terminate two (2) years after the earlier of the expiration or termination of this Agreement.", change: "계약 종료일을 기준으로 짧은 기간 뒤 모든 의무가 끝납니다.", protects: "의무 범위와 기간의 최소화", burden: "HIGH" },
    },
  },
  residuals: {
    ...DEFAULT,
    meaning: "기억에 남은 정보를 자유롭게 쓸 수 있게 하는 조항입니다.",
    rights: ["받는 쪽이 기억에 남은 정보를 사용할 수 있습니다."],
    exceptions: ["비밀유지 의무의 예외로 작동합니다."],
    legal: "잔존 지식 조항은 비밀유지 의무의 예외로 작동하므로 범위가 넓으면 본 의무를 사실상 약화할 수 있습니다.",
    commercial: "주는 쪽은 핵심 노하우가 상대의 제품에 쓰일 수 있습니다.",
    operational: "어떤 정보가 '기억'인지 사후 입증이 어렵습니다.",
    strategy: "영업비밀·문서·사본을 제외하고 특허 실시권이 아님을 밝힙니다.",
    acceptance: "제외 범위를 좁히는 요청은 협상 여지가 있다고 추정합니다.",
    protects: "disclosing",
    tiers: {
      minimum: { text_en: "Residual knowledge shall not include trade secrets of the Disclosing Party.", change: "영업비밀을 잔존 지식에서 뺍니다.", protects: "영업비밀", burden: "LOW" },
      recommended: { text_en: "Residual knowledge shall not include trade secrets, and shall not extend to documents, files, or copies; nothing in this Section grants any license under any patent, copyright, or other right.", change: "영업비밀·문서 제외와 권리 비부여를 함께 넣습니다.", protects: "영업비밀, 문서 자료, 지식재산", burden: "MEDIUM" },
      strong: { text_en: "Delete the residuals clause in its entirety.", change: "잔존 지식 조항을 삭제합니다.", protects: "모든 비밀정보", burden: "HIGH" },
    },
  },
  non_solicit: {
    ...DEFAULT,
    meaning: "비밀유지와 별도로 채용 유인이나 경업을 제한하는 조항입니다.",
    restrictions: ["상대 인력 채용 또는 경쟁 사업이 제한됩니다."],
    legal: "경업·채용 제한은 비밀유지와 다른 성격의 의무이며, 효력 범위는 준거법과 기간·지역 제한에 따라 달라질 수 있습니다.",
    commercial: "사업·채용 활동이 NDA 목적과 무관하게 묶일 수 있습니다.",
    operational: "인사·영업 부서가 제한 내용을 알고 있어야 합니다.",
    strategy: "삭제를 먼저 요청하고, 어려우면 적극적 유인만 짧은 기간 제한합니다.",
    acceptance: "NDA에 경업 제한을 두는 것은 통상적이지 않아 삭제 요청이 받아들여질 가능성이 있다고 추정합니다.",
    critical: true,
    protects: "receiving",
    tiers: {
      minimum: { text_en: "This restriction shall apply only to active solicitation and shall last twelve (12) months from the Effective Date.", change: "적극적 유인으로 한정하고 기간을 둡니다.", protects: "일반 채용 활동", burden: "LOW" },
      recommended: { text_en: "This restriction shall not apply to general solicitations not targeted at the other party's employees, or to persons who contact a party on their own initiative, and shall last twelve (12) months.", change: "일반 공고·자발적 지원을 예외로 둡니다.", protects: "채용 자유", burden: "MEDIUM" },
      strong: { text_en: "Delete the non-solicitation and non-competition provisions in their entirety.", change: "조항을 삭제합니다.", protects: "채용·사업 자유 전체", burden: "HIGH" },
    },
  },
  indemnity: {
    ...DEFAULT,
    meaning: "위반 시 손해를 배상하거나 보전하도록 정하는 조항입니다.",
    obligations: ["위반으로 생긴 손해를 보전합니다."],
    legal: "책임 범위와 상한이 없으면 실제 손해를 넘는 부담이 생길 수 있습니다. 위약금·손해배상 예정액의 효력은 준거법에 따라 판단됩니다.",
    commercial: "책임 상한이 없으면 거래 규모에 비해 위험이 커집니다.",
    operational: "보험·내부 승인 기준과 맞는지 확인이 필요합니다.",
    strategy: "직접 손해로 한정하고 상한을 두는 안을 제시합니다.",
    acceptance: "상한 설정은 상대가 거부할 수 있어 협상이 필요하다고 추정합니다.",
    critical: true,
    protects: "receiving",
    tiers: {
      minimum: { text_en: "Liability under this Section shall be limited to direct damages actually incurred.", change: "직접 손해로 한정합니다.", protects: "간접·특별 손해 부담", burden: "LOW" },
      recommended: { text_en: "Each party's liability under this Agreement shall be limited to direct damages actually incurred and shall not exceed [amount], except for willful misconduct.", change: "직접 손해 한정과 금액 상한을 둡니다.", protects: "책임 총액", burden: "MEDIUM" },
      strong: { text_en: "Delete the indemnity provision; remedies shall be limited to those available under applicable law for proven breach.", change: "별도 배상 조항을 삭제합니다.", protects: "계약상 추가 배상 의무", burden: "HIGH" },
    },
  },
  remedies: {
    ...DEFAULT,
    meaning: "위반 시 구제수단을 정하는 조항입니다.",
    rights: ["한쪽이 금지명령 등 구제를 청구할 수 있습니다."],
    legal: "구제수단이 한쪽에만 있으면 권리 비대칭이 생깁니다. 금지명령 가능 여부는 준거법과 관할 법원에 따라 다릅니다.",
    commercial: "분쟁 시 협상력이 한쪽으로 기울 수 있습니다.",
    operational: "분쟁 대응 비용과 절차를 미리 확인해야 합니다.",
    strategy: "구제수단을 쌍방으로 바꾸거나 입증 요건을 넣습니다.",
    acceptance: "쌍방화 요청은 받아들여질 가능성이 있다고 추정합니다.",
    protects: "receiving",
    tiers: {
      minimum: { text_en: "Either party may seek injunctive relief for a breach of this Agreement.", change: "구제수단을 쌍방으로 합니다.", protects: "대칭적 구제", burden: "LOW" },
      recommended: { text_en: "Either party may seek injunctive relief upon a showing of actual or threatened breach, in addition to other remedies available at law.", change: "쌍방화와 위반 입증 요건을 넣습니다.", protects: "근거 없는 청구 방어", burden: "MEDIUM" },
      strong: { text_en: "Remedies shall be limited to those available under applicable law upon proof of breach and resulting damages.", change: "계약상 추가 구제를 없앱니다.", protects: "추가 구제 부담", burden: "HIGH" },
    },
  },
  retention: {
    ...DEFAULT,
    meaning: "받은 자료를 돌려주거나 파기하지 않고 보관할 수 있게 하는 조항입니다.",
    rights: ["받는 쪽이 자료를 보관할 수 있습니다."],
    legal: "반환·파기 의무가 없으면 계약 종료 뒤에도 자료가 남아 비밀유지 의무의 실효성이 떨어질 수 있습니다.",
    commercial: "주는 쪽은 종료 뒤 자료 통제를 잃습니다.",
    operational: "종료 시 자료 회수 절차가 없습니다.",
    strategy: "요청 시 반환·파기와 확인서를 요구합니다.",
    acceptance: "반환·파기 의무는 통상적이어서 받아들여질 가능성이 있다고 추정합니다.",
    protects: "disclosing",
    tiers: {
      minimum: { text_en: "Upon request, the Receiving Party shall return or destroy all Confidential Information.", change: "요청 시 반환·파기 의무를 넣습니다.", protects: "자료 회수", burden: "LOW" },
      recommended: { text_en: "Upon request or termination, the Receiving Party shall return or destroy all Confidential Information and certify such destruction in writing, except copies retained under automatic backup systems, which remain subject to this Agreement.", change: "확인서와 백업 예외를 둡니다.", protects: "자료 회수와 확인", burden: "MEDIUM" },
      strong: { text_en: "Within ten (10) days after termination, the Receiving Party shall return all Confidential Information and permanently delete all copies, including backups, and certify such deletion in writing.", change: "백업까지 삭제하고 기한을 둡니다.", protects: "모든 사본 회수", burden: "HIGH" },
    },
  },
  scope: {
    ...DEFAULT,
    meaning: "비밀정보의 범위를 넓게 정하는 조항입니다.",
    obligations: ["표시 여부와 관계없이 넓은 정보에 비밀유지 의무를 집니다."],
    legal: "표시 요건 없이 '모든 정보'를 비밀정보로 정하면 의무 범위가 불명확해질 수 있습니다.",
    commercial: "받는 쪽은 어떤 정보를 관리해야 하는지 알기 어렵습니다.",
    operational: "모든 수령 정보를 비밀로 관리해야 합니다.",
    strategy: "표시 요건이나 구두 공개 후 서면 확인 요건을 넣습니다.",
    acceptance: "표시 요건 추가는 흔한 요청이라고 추정합니다.",
    critical: true,
    protects: "receiving",
    tiers: {
      minimum: { text_en: "Confidential Information shall mean information that is marked or identified as confidential at the time of disclosure.", change: "표시 요건을 넣습니다.", protects: "의무 범위 명확성", burden: "LOW" },
      recommended: { text_en: "Confidential Information shall mean information marked as confidential, or, if disclosed orally, identified as confidential at the time of disclosure and summarized in writing within thirty (30) days.", change: "구두 공개 확인 절차를 추가합니다.", protects: "구두 정보의 범위", burden: "MEDIUM" },
      strong: { text_en: "Confidential Information shall be limited to the specific information listed in Schedule A.", change: "목록에 적힌 정보로 한정합니다.", protects: "의무 범위 최소화", burden: "HIGH" },
    },
  },
  strict_liability: {
    ...DEFAULT,
    meaning: "과실 여부와 관계없이 책임을 지게 하는 조항입니다.",
    obligations: ["주의 정도와 관계없이 유출 책임을 집니다."],
    legal: "통상적인 NDA는 합리적인 주의 의무를 기준으로 하는 경우가 많습니다.",
    commercial: "통제할 수 없는 사고까지 책임이 넓어질 수 있습니다.",
    operational: "보안 수준을 입증할 기록이 필요합니다.",
    strategy: "합리적 주의 기준으로 바꿉니다.",
    acceptance: "합리적 주의 기준은 통상적이어서 받아들여질 가능성이 있다고 추정합니다.",
    protects: "receiving",
    tiers: {
      minimum: { text_en: "The Receiving Party shall use at least a reasonable degree of care to protect Confidential Information.", change: "합리적 주의 기준으로 바꿉니다.", protects: "무과실 책임 회피", burden: "LOW" },
      recommended: { text_en: "The Receiving Party shall protect Confidential Information with the same degree of care it uses for its own similar information, but no less than reasonable care.", change: "자기 정보 기준과 합리적 주의를 함께 둡니다.", protects: "책임 기준 명확성", burden: "LOW" },
      strong: { text_en: "The Receiving Party shall be liable only for disclosures resulting from its gross negligence or willful misconduct.", change: "중과실·고의로 한정합니다.", protects: "책임 범위 최소화", burden: "HIGH" },
    },
  },
  jurisdiction: {
    ...DEFAULT,
    meaning: "분쟁을 해결할 법원과 준거법을 한쪽에 유리하게 정하는 조항입니다.",
    legal: "준거법과 관할은 다른 조항의 해석 기준이 되므로, 확인 전에는 다른 조항의 법적 효력을 단정할 수 없습니다.",
    commercial: "먼 관할은 분쟁 비용을 높입니다.",
    operational: "분쟁 시 현지 대리인이 필요할 수 있습니다.",
    strategy: "중립 관할이나 피고 소재지 관할을 제안합니다.",
    acceptance: "관할 변경은 상대가 쉽게 받아들이지 않을 수 있다고 추정합니다.",
    protects: "receiving",
    tiers: {
      minimum: { text_en: "Disputes shall be submitted to the courts of the defendant's principal place of business.", change: "피고 소재지 관할로 바꿉니다.", protects: "분쟁 비용 균형", burden: "MEDIUM" },
      recommended: { text_en: "Disputes shall be finally resolved by arbitration in a mutually agreed neutral venue.", change: "중립 중재로 바꿉니다.", protects: "중립 절차", burden: "MEDIUM" },
      strong: { text_en: "This Agreement shall be governed by the laws of, and disputes submitted to the courts of, the Receiving Party's jurisdiction.", change: "받는 쪽 관할로 바꿉니다.", protects: "분쟁 비용 최소화", burden: "HIGH" },
    },
  },
  compelled_disclosure: {
    ...DEFAULT,
    meaning: "법령·법원 명령에 따른 공개를 허용하는 조항입니다.",
    exceptions: ["법적 의무에 따른 공개는 의무 위반이 아닙니다."],
    legal: "법적 공개 예외는 통상적이며, 사전 통지와 최소 공개 요건이 함께 쓰이는 경우가 많습니다.",
    commercial: "통지 없이 공개되면 주는 쪽이 대응할 기회를 잃습니다.",
    operational: "공개 요청 접수 시 통지 절차가 필요합니다.",
    strategy: "사전 통지와 최소 공개 요건을 넣습니다.",
    acceptance: "통지 요건은 통상적이어서 받아들여질 가능성이 있다고 추정합니다.",
    protects: "disclosing",
    tiers: {
      minimum: { text_en: "The Receiving Party shall give prompt written notice of any compelled disclosure, where legally permitted.", change: "사전 통지를 넣습니다.", protects: "대응 기회", burden: "LOW" },
      recommended: { text_en: "The Receiving Party shall give prompt written notice, where legally permitted, and disclose only the portion legally required.", change: "통지와 최소 공개를 넣습니다.", protects: "공개 범위", burden: "LOW" },
      strong: { text_en: "The Receiving Party shall give prompt notice, cooperate in seeking a protective order at the Disclosing Party's request, and disclose only the portion legally required.", change: "보호명령 협조까지 넣습니다.", protects: "공개 통제", burden: "MEDIUM" },
    },
  },
  return_archive: {
    ...DEFAULT,
    meaning: "반환·파기 뒤에도 보관용 사본을 남길 수 있게 하는 조항입니다.",
    exceptions: ["보관 사본은 반환·파기 의무의 예외입니다."],
    legal: "보관 사본 예외는 흔하지만, 남은 사본에 비밀유지 의무가 계속되는지 정해야 합니다.",
    commercial: "주는 쪽은 사본이 남는 범위를 알아야 합니다.",
    operational: "보관 사본의 접근 통제가 필요합니다.",
    strategy: "보관 사본에도 의무가 계속됨을 밝힙니다.",
    acceptance: "받아들여질 가능성이 높다고 추정합니다.",
    protects: "disclosing",
    tiers: {
      minimum: { text_en: "Any retained archival copy shall remain subject to this Agreement.", change: "보관 사본에 의무가 계속됩니다.", protects: "보관 사본 보호", burden: "LOW" },
      recommended: { text_en: "One archival copy may be retained solely for legal compliance, shall be accessible only to legal personnel, and shall remain subject to this Agreement.", change: "목적·접근자를 제한합니다.", protects: "보관 사본 통제", burden: "LOW" },
      strong: { text_en: "No copies may be retained after return or destruction.", change: "보관 예외를 없앱니다.", protects: "모든 사본 회수", burden: "MEDIUM" },
    },
  },
  purpose: { ...DEFAULT, meaning: "비밀정보를 쓸 수 있는 목적을 정하는 조항입니다.", restrictions: ["정한 목적 외 사용이 제한됩니다."] },
  exclusions: { ...DEFAULT, meaning: "비밀정보에서 빠지는 정보(공지 정보 등)를 정하는 조항입니다.", exceptions: ["공지·기보유·독자 개발·제3자 적법 취득 정보는 제외됩니다."] },
  return_destroy: { ...DEFAULT, meaning: "자료의 반환·파기 의무를 정하는 조항입니다.", obligations: ["요청 또는 종료 시 자료를 반환·파기합니다."] },
  definition: { ...DEFAULT, meaning: "비밀정보의 정의를 정하는 조항입니다." },
  obligations: { ...DEFAULT, meaning: "비밀정보를 보호할 의무를 정하는 조항입니다.", obligations: ["비밀정보를 보호하고 목적 외 공개를 하지 않습니다."] },
  no_license: { ...DEFAULT, meaning: "정보 제공이 권리 이전이나 라이선스가 아님을 정하는 조항입니다." },
  governing_law: { ...DEFAULT, meaning: "준거법과 분쟁 해결 방법을 정하는 조항입니다." },
  boilerplate: { ...DEFAULT, meaning: "계약 일반 사항을 정하는 조항입니다." },
  other: DEFAULT,
};

export function knowledgeFor(issueType: string): IssueKnowledge {
  return KNOWLEDGE[issueType] ?? DEFAULT;
}
