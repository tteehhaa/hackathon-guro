export const RULES_VERSION = "r2";
export const PROMPT_VERSION = "p4b";
export const DISCLAIMER = "법률 자문이 아닌 검토 보조";
export const AI_NOTICE = "AI 초안 — 사람 확인 전";
export const MIN_CHARS = 80;
export const MAX_CHARS = 12_000;
export const MAX_FILE_BYTES = 4_000_000;
export const MAX_PAGES = 30;
export const MAX_CHUNKS = 40;

export type Color = "red" | "yellow" | "green" | "review";
export type Role = "disclosing" | "receiving" | "mutual";
export type Purpose = "sign" | "amend" | "report";
export type SampleId = "fair" | "toxic" | "sales" | "msa";

export const COLOR_LABEL: Record<Color, string> = {
  red: "서명 전 꼭 확인",
  yellow: "확인 권장",
  green: "특별한 문제 없음",
  review: "추가 확인 필요",
};

export const ROLE_LABEL: Record<Role, string> = {
  disclosing: "주는 쪽",
  receiving: "받는 쪽",
  mutual: "쌍방",
};

export const PURPOSE_LABEL: Record<Purpose, string> = {
  sign: "서명 전 검토",
  amend: "상대방 수정 요청",
  report: "내부 보고",
};

export const COLOR_RANK: Record<Color, number> = {
  red: 0,
  yellow: 1,
  review: 2,
  green: 3,
};

export type Summary = { red: number; yellow: number; green: number; review: number };

export type ScreenReport = {
  label: "규칙 기반 1차 판단";
  disclaimer: string;
  docHash: string;
  rulesVersion: string;
  isNda: {
    verdict: "nda" | "ambiguous" | "not_nda";
    score: number;
    confidence: "high" | "medium" | "low";
    decidedBy: "score" | "hard_rule" | "coexist_rule";
  };
  ndaTitle: boolean;
  coreClauses: {
    found: number;
    total: number;
    items: { id: string; name: string; found: boolean; clause: string | null; quote: string | null }[];
  };
  decisiveSignals: {
    type: string;
    signal: string;
    clause: string;
    heading: string;
    cue: string;
    penalty: number;
  }[];
  contractTypeGuess: { type: string | null; label: string | null };
  partyStructure: "unilateral" | "mutual" | "unknown";
  estimatedRole: { value: Role; needsConfirm: boolean };
  docPurpose: "investment" | "mna" | "collaboration" | "hiring" | "unknown";
  language: "en" | "ko";
  governingLaw: string | null;
  term: string | null;
  clauseCount: number;
  missing: { item: string; label: string }[];
  confidentialityClauseOnly: boolean;
  evidence: { kind: "core" | "decisive" | "title"; clause: string | null; quote: string }[];
  actions: string[];
  optionalAiUsed: boolean;
};

export type JudgmentStatus = "CONFIRMED" | "PARTIAL" | "HOLD";
export type NegotiationTier = "MUST_FIX" | "SHOULD_NEGOTIATE" | "ACCEPTABLE";
export type CommercialDimension = "operations" | "cost" | "security" | "business" | "dispute" | "leverage";
/** GENERAL_PRINCIPLE: drafting practice, no source. CHECK_REQUIRED: names a statute/case nobody verified. SOURCED: checked source (never from the model). */
export type LegalVerification = "GENERAL_PRINCIPLE" | "CHECK_REQUIRED" | "SOURCED";

export type PartySide = { favorable: string[]; unfavorable: string[] };

export type RevisionOption = { text_en: string; purpose: string; effect: string; rejection_reason: string };

/** Structured per-clause analysis. Evaluation (favorable / unfavorable / negotiate) is allowed here and must cite the clause. */
export type FindingDetail = {
  /** Perspective the priority and revisions were written for. */
  for_role: Role;
  core: string;
  rights: string[];
  obligations: string[];
  party_assessments: { receiving: PartySide; disclosing: PartySide };
  legal_basis: { principle: string; application: string; uncertainty: string; verification: LegalVerification }[];
  commercial_basis: { dimension: CommercialDimension; note: string }[];
  judgment_status: JudgmentStatus;
  status_reason: string | null;
  negotiation_priority: NegotiationTier | null;
  priority_reason: string;
  revision_options: { minimum: RevisionOption; recommended: RevisionOption; strong: RevisionOption } | null;
  source_references: { quote: string; start: number; end: number }[];
  /** How other clauses change this clause's effect, as the model read the whole contract. Clause ids are checked. */
  related_clauses: { clause_id: number; effect: string }[];
};

/** How another clause changes this clause's effect for one party. */
export type FindingInteraction = {
  clause_ids: number[];
  for_party: "receiving" | "disclosing";
  tone: "unfavorable" | "favorable";
  effect: string;
  /** True when this interaction raised the party's colour for this clause. */
  raised: boolean;
  source: "rules" | "ai";
  /** Rule revisions for the party this interaction burdens, used when the clause has none for that party. */
  tiers?: Record<"minimum" | "recommended" | "strong", { text_en: string; change: string; protects: string; burden: "LOW" | "MEDIUM" | "HIGH" }>;
};

export type Finding = {
  clause_id: number;
  issue_type: string;
  issue: string;
  colors: Record<Role, Color>;
  color: Color;
  /** 조항 요약 — 사실 서술 한 줄 ("~에 관한 조항입니다"). */
  reason: string;
  /** 수정 예시 — 위험일 때만, 한 문장. */
  suggestion: string;
  /** 확인할 부분 — 위험 2~3개, 주의 1개, 양호·판단 보류 없음. */
  checks: string[];
  quote: string;
  quote_span: { start: number; end: number } | null;
  confidence: "high" | "medium" | "low";
  /** rules: rule engine only. ai: model only (no rule matched). rules+ai: rule detection with model context analysis. */
  source: "ai" | "rules" | "prepared" | "rules+ai";
  /** rules+ai only: both colour sets, kept so a person can see where rule and model disagree. */
  signals?: { rule: Record<Role, Color>; ai: Record<Role, Color> };
  /** Effects of other clauses on this one (rules interaction pass). */
  interactions?: FindingInteraction[];
  /** Model-written structured analysis (validated). Absent for rule findings: the analysis engine fills it from rules. */
  detail?: FindingDetail;
};

export type ReviewChunk = {
  id: number;
  stableId: string;
  number: string;
  heading: string;
  start: number;
  end: number;
};

export type ReviewBody = {
  mode: "live" | "mixed" | "mock" | "fallback";
  modeLabel: string;
  disclaimer: string;
  aiNotice: string;
  docHash: string;
  reviewKey: string;
  promptVersion: string;
  model: string;
  deduped: boolean;
  role: Role;
  purpose: Purpose;
  confidentialityOnly: boolean;
  chunks: ReviewChunk[];
  findings: Finding[];
  summary: Summary;
  summaryByRole: Record<Role, Summary>;
  notices: string[];
  rulesVersion: string;
  errorCode: string | null;
};
