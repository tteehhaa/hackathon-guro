# NDA Brief 2.0 실제 결과물 — 샘플 NDA (nda-toxic)

> 법률 자문이 아닌 검토 보조 · AI 초안 — 사람 확인 전 · 가상 문서 — 실제 계약 아님

## 0. 입력과 실행 조건 (정직 고지)

- 요청 파일 `NDA Brief(1).pdf`는 이 컴퓨터에 없었습니다. 찾은 파일은 `~/Downloads/NDA Brief.pdf` 하나입니다.
- 이 PDF는 계약서 원본이 아니라 **기존 버전이 출력한 결과지**(받는 쪽 · 내부 보고, 위험 5 · 주의 2 · 양호 4 · 보류 0)입니다. 그래서 이 문서를 "기존 결과"로 썼습니다.
- PDF를 그대로 다시 분석하면 기존 결과 문구(조항 요약, 확인할 부분)가 계약 본문에 섞입니다. 그래서 PDF 안의 계약 본문과 **글자 단위로 같은** 샘플 원문 `data/samples/nda-toxic.md`를 입력으로 썼습니다.
- 신규 분석은 **운영 서버**(https://hackathon-guro-sepia.vercel.app, 커밋 5bffe03) `POST /api/review`를 실제로 호출한 응답입니다.
  - 응답 정보: mode `live` · model `gemini-3.8-flash` · prompt `p3` · rules `r2`
  - 그 응답에 결과 화면과 같은 `buildAnalysis`(준거법: 운영 `/api/screen` 판정값 "the Disclosing Party's home jurisdiction")를 적용했습니다.
- **Gemini는 이 문서에서 호출되지 않았습니다.**
  - 서비스는 규칙이 판정하지 못한 조항만 AI로 보냅니다(규칙 우선).
  - 이 샘플은 11개 조항이 모두 규칙에 걸려, 운영 응답의 모든 조항이 `source: "rules"`입니다.
  - 따라서 아래 결과는 **실제 운영 경로의 실제 출력**이지만, p3 프롬프트로 만든 AI 분석은 아닙니다.
- 모든 조항을 p3로 Gemini에 보내는 강제 실행도 시도했습니다. 하지만 로컬 환경에 Gemini 키가 없어 mock 모드로 응답했고, 결과는 쓰지 않았습니다.
  - 프로젝트 규칙상 `.env` 파일은 열지 않았습니다.
  - 운영 키는 Vercel에만 있습니다.
  - 임시 코드는 되돌렸습니다.
- 기존 결과:
  - 받는 쪽: PDF와 같은 내용입니다. 2.0 이전 커밋 844f39c를 실제 실행해 색·요약·확인할 부분·수정 예시가 PDF와 같은 것을 확인했습니다.
  - 주는 쪽: 같은 커밋을 실제 실행한 결과입니다.

## 1. Receiving Party(받는 쪽) 관점 전체 결과

- 신호등: 위험 5 · 주의 2 · 양호 4 · 판단 보류 0
- 분석 요약: 위험(HIGH) 5 · 주의(MEDIUM) 2 · 유리 4 · 보류 0 · 추가 확인 필요 0
- MUST FIX: Article 1 Definition of Confidential Information, Article 4 Term, Article 6 Non-Solicitation, Article 8 Indemnity
- 서명 전 확인: Article 1 Definition of Confidential Information / Article 4 Term / Article 6 Non-Solicitation / Article 8 Indemnity / 비밀정보 예외(공지·기보유·독자 개발 정보) 조항을 찾지 못했습니다.
- 엔진: model gemini-3.8-flash · prompt p3 · ruleset r2+v2-r1 · schema s2.0
- 안내: 문서 안에 검토 결과를 바꾸라는 문장이 있어 무시했습니다.

### 조항 요약표

| 조항 | 신호 | 위험도 | 협상 | 판단 상태 | 받는 쪽 | 주는 쪽 | 수정안 |
|---|---|---|---|---|---|---|---|
| Article 1 Definition of Confidential Information | 위험 | HIGH | MUST_FIX | CONFIRMED | 불리 | 유리 | 3개 |
| Article 2 Purpose | 양호 | LOW | ACCEPTABLE | CONFIRMED | 중립·통상 | 중립·통상 | - |
| Article 3 Confidentiality Obligations | 주의 | MEDIUM | SHOULD_NEGOTIATE | CONFIRMED | 다소 불리 | 유리 | 3개 |
| Article 4 Term | 위험 | HIGH | MUST_FIX | CONFIRMED | 불리 | 다소 불리 | 3개 |
| Article 5 Residual Knowledge | 양호 | LOW | ACCEPTABLE | CONFIRMED | 유리 | 불리 | - |
| Article 6 Non-Solicitation | 위험 | HIGH | MUST_FIX | CONFIRMED | 불리 | 유리 | 3개 |
| Article 7 Remedies | 위험 | HIGH | SHOULD_NEGOTIATE | CONFIRMED | 불리 | 유리 | 3개 |
| Article 8 Indemnity | 위험 | HIGH | MUST_FIX | CONFIRMED | 불리 | 유리 | 3개 |
| Article 9 Retention | 양호 | LOW | ACCEPTABLE | CONFIRMED | 유리 | 불리 | - |
| Article 10 Governing Law and Jurisdiction | 주의 | MEDIUM | SHOULD_NEGOTIATE | CONFIRMED | 다소 불리 | 유리 | 3개 |
| Article 11 Miscellaneous | 양호 | LOW | ACCEPTABLE | CONFIRMED | 중립·통상 | 중립·통상 | - |

### 조항 간 분석

- **EXCEPTION_OVERRIDES** (5:ad38205b394b, 1:ddd6250dcaa6) · 위험 HIGH · 협상 필요 예
  - 잔존 지식 예외가 비밀유지 의무 본문의 범위를 크게 줄일 수 있습니다.
  - 영향: 기억에 남은 정보라는 이유로 비밀정보 사용이 허용될 수 있습니다.
  - 권장: 잔존 지식에서 영업비밀·문서를 제외하거나 조항을 삭제합니다.
  - 근거 원문: "unaided memory of its personnel as a result of access to Confidential Informatio" · "any and all information, in any form, whether or not marked as confidential, tha"
- **LIABILITY_IMBALANCE** (8:b9c4d3b4f0d4, 7:89003af7853f) · 위험 HIGH · 협상 필요 예
  - 한쪽에만 책임·구제를 두고, 책임 상한 조항은 없습니다.
  - 영향: 위반 시 책임 범위가 정해지지 않아 부담이 커질 수 있습니다.
  - 권장: 책임 상한 또는 직접 손해 한정 조항을 추가합니다.
  - 근거 원문: "indemnify and hold harmless the Disclosing Party against all losses, liabilities" · "without posting any bond. The Receiving Party has no corresponding right to seek"
- **CUMULATIVE_REMEDIES** (7:89003af7853f, 8:b9c4d3b4f0d4) · 위험 MEDIUM · 협상 필요 예
  - 금지명령 같은 구제와 손해배상을 함께 청구할 수 있게 되어 있습니다.
  - 영향: 한 번의 위반에 여러 구제가 겹쳐 부담이 커질 수 있습니다.
  - 권장: 구제수단의 요건(위반 입증)과 중복 청구 제한을 정합니다.
  - 근거 원문: "without posting any bond. The Receiving Party has no corresponding right to seek" · "indemnify and hold harmless the Disclosing Party against all losses, liabilities"
- **MISSING_PROTECTION** (해당 조항 없음) · 위험 MEDIUM · 협상 필요 예
  - 비밀정보 예외(공지·기보유·독자 개발 정보) 조항을 찾지 못했습니다.
  - 영향: 해당 사항이 정해지지 않아 해석 다툼이 생길 수 있습니다.
  - 권장: 표준 예외 조항을 추가합니다.

### 협상 계획

1. [P0 · MUST_FIX] 1:ddd6250dcaa6: 서명 후에는 되돌리기 어려운 부담입니다. — 전략: 표시 요건이나 구두 공개 후 서면 확인 요건을 넣습니다.
2. [P0 · MUST_FIX] 4:0697d678f747: 서명 후에는 되돌리기 어려운 부담입니다. — 전략: 일반 정보는 정한 기간, 영업비밀은 별도 기간으로 나누어 제안합니다.
3. [P0 · MUST_FIX] 6:391cc0e76d78: 서명 후에는 되돌리기 어려운 부담입니다. — 전략: 삭제를 먼저 요청하고, 어려우면 적극적 유인만 짧은 기간 제한합니다.
4. [P0 · MUST_FIX] 8:b9c4d3b4f0d4: 서명 후에는 되돌리기 어려운 부담입니다. — 전략: 직접 손해로 한정하고 상한을 두는 안을 제시합니다.
5. [P1 · SHOULD_NEGOTIATE] 7:89003af7853f: 의뢰인에게 불리한 조항입니다. — 전략: 구제수단을 쌍방으로 바꾸거나 입증 요건을 넣습니다.
6. [P1 · SHOULD_NEGOTIATE] 8:b9c4d3b4f0d4: 한쪽에만 책임·구제를 두고, 책임 상한 조항은 없습니다. — 전략: 책임 상한 또는 직접 손해 한정 조항을 추가합니다.
7. [P2 · SHOULD_NEGOTIATE] 3:478a53c89ddc: 조정하면 부담을 줄일 수 있습니다. — 전략: 합리적 주의 기준으로 바꿉니다.
8. [P2 · SHOULD_NEGOTIATE] 10:29c12a767faf: 조정하면 부담을 줄일 수 있습니다. — 전략: 중립 관할이나 피고 소재지 관할을 제안합니다.
9. [P2 · SHOULD_NEGOTIATE] 7:89003af7853f: 금지명령 같은 구제와 손해배상을 함께 청구할 수 있게 되어 있습니다. — 전략: 구제수단의 요건(위반 입증)과 중복 청구 제한을 정합니다.
10. [P2 · SHOULD_NEGOTIATE] 조항 간: 비밀정보 예외(공지·기보유·독자 개발 정보) 조항을 찾지 못했습니다. — 전략: 표준 예외 조항을 추가합니다.

### 조항별 전체 결과

#### Article 1 Definition of Confidential Information
- 위험도: HIGH · 협상 우선순위: MUST FIX (서명 전 수정) (P0) · 판단 상태: CONFIRMED 판단 확정 · 신뢰도 HIGH
- 당사자 위치: 받는 쪽 불리 / 주는 쪽 유리
- 우선순위 이유: 책임 범위가 넓고 서명 후에는 되돌리기 어려운 부담이라 계약 체결 전에 수정이 필요합니다.
- 핵심 내용: 비밀정보의 범위를 넓게 정하는 조항입니다.
- 우리 쪽 유리한 점:
  - 없음
- 우리 쪽 불리한 점:
  - 받는 쪽은 어떤 정보를 관리해야 하는지 알기 어렵습니다.
- 상대방 유리한 점:
  - 표시하지 않은 정보까지 보호받을 수 있습니다.
- 상대방 불리한 점:
  - 없음
- 법적 근거:
  - [일반 원칙] 표시 요건 없이 '모든 정보'를 비밀정보로 정하면 의무 범위가 불명확해질 수 있습니다. / 적용: "any and all information, in any form, whether or not marked as confidential, tha" 문구에 적용됩니다. / 불확실성: the Disclosing Party's home jurisdiction 기준의 법령·판례는 확인하지 않았습니다.
- 상업적 근거:
  - [업무 부담] 받는 쪽은 어떤 정보를 관리해야 하는지 알기 어렵습니다.
  - [업무 부담] 모든 수령 정보를 비밀로 관리해야 합니다.
- 근거 원문: "any and all information, in any form, whether or not marked as confidential, tha"
- 수정안 (최종 법률 문안 아님):
  - 1. 최소 수정: `Confidential Information shall mean information that is marked or identified as confidential at the time of disclosure.`
    - 목적: 기존 구조를 유지하며 가장 큰 불이익만 제거합니다.
    - 기대 효과: 표시 요건을 넣습니다. 보호되는 부분: 의무 범위 명확성.
    - 거절 가능성(추정): 변경 폭이 작아 상대방이 거절할 이유가 적을 것으로 추정합니다.
  - 2. 권장 수정: `Confidential Information shall mean information marked as confidential, or, if disclosed orally, identified as confidential at the time of disclosure and summarized in writing within thirty (30) days.`
    - 목적: 법적·상업적 균형을 고려해 의뢰인의 이익을 합리적으로 보호합니다.
    - 기대 효과: 구두 공개 확인 절차를 추가합니다. 보호되는 부분: 구두 정보의 범위.
    - 거절 가능성(추정): 상대방의 관리 부담이나 보호 범위가 바뀌어 일부 조정을 요구할 수 있다고 추정합니다.
  - 3. 강한 보호: `Confidential Information shall be limited to the specific information listed in Schedule A.`
    - 목적: 의뢰인의 위험을 최대한 줄입니다.
    - 기대 효과: 목록에 적힌 정보로 한정합니다. 보호되는 부분: 의무 범위 최소화.
    - 거절 가능성(추정): 상대방의 보호가 크게 줄어 거절할 가능성이 높다고 추정합니다.

#### Article 2 Purpose
- 위험도: LOW · 협상 우선순위: ACCEPTABLE (수용 가능) (P3) · 판단 상태: CONFIRMED 판단 확정 · 신뢰도 HIGH
- 당사자 위치: 받는 쪽 중립·통상 / 주는 쪽 중립·통상
- 우선순위 이유: 현재 문안으로 수용할 수 있는 사항입니다.
- 핵심 내용: 비밀정보를 쓸 수 있는 목적을 정하는 조항입니다.
- 우리 쪽 유리한 점:
  - 양측에 같은 기준이 적용되는 통상적인 조항입니다.
- 우리 쪽 불리한 점:
  - 없음
- 상대방 유리한 점:
  - 양측에 같은 기준이 적용되는 통상적인 조항입니다.
- 상대방 불리한 점:
  - 없음
- 법적 근거: 없음(평가 대상 아님)
- 상업적 근거: 없음
- 근거 원문: "solely for the purpose of evaluating a possible supply relationship with the Dis"
- 수정안: 없음

#### Article 3 Confidentiality Obligations
- 위험도: MEDIUM · 협상 우선순위: SHOULD NEGOTIATE (협상 권장) (P2) · 판단 상태: CONFIRMED 판단 확정 · 신뢰도 HIGH
- 당사자 위치: 받는 쪽 다소 불리 / 주는 쪽 유리
- 우선순위 이유: 부담이 있지만 협상으로 줄일 수 있는 사항입니다.
- 핵심 내용: 과실 여부와 관계없이 책임을 지게 하는 조항입니다.
- 우리 쪽 유리한 점:
  - 없음
- 우리 쪽 불리한 점:
  - 통제할 수 없는 사고까지 책임이 넓어질 수 있습니다.
- 상대방 유리한 점:
  - 과실 입증 없이 유출 책임을 물을 수 있습니다.
- 상대방 불리한 점:
  - 없음
- 법적 근거:
  - [일반 원칙] 통상적인 NDA는 합리적인 주의 의무를 기준으로 하는 경우가 많습니다. / 적용: "regardless of fault or the care taken." 문구에 적용됩니다. / 불확실성: the Disclosing Party's home jurisdiction 기준의 법령·판례는 확인하지 않았습니다.
- 상업적 근거:
  - [비용·손해] 통제할 수 없는 사고까지 책임이 넓어질 수 있습니다.
  - [업무 부담] 보안 수준을 입증할 기록이 필요합니다.
- 근거 원문: "regardless of fault or the care taken."
- 수정안 (최종 법률 문안 아님):
  - 1. 최소 수정: `The Receiving Party shall use at least a reasonable degree of care to protect Confidential Information.`
    - 목적: 기존 구조를 유지하며 가장 큰 불이익만 제거합니다.
    - 기대 효과: 합리적 주의 기준으로 바꿉니다. 보호되는 부분: 무과실 책임 회피.
    - 거절 가능성(추정): 변경 폭이 작아 상대방이 거절할 이유가 적을 것으로 추정합니다.
  - 2. 권장 수정: `The Receiving Party shall protect Confidential Information with the same degree of care it uses for its own similar information, but no less than reasonable care.`
    - 목적: 법적·상업적 균형을 고려해 의뢰인의 이익을 합리적으로 보호합니다.
    - 기대 효과: 자기 정보 기준과 합리적 주의를 함께 둡니다. 보호되는 부분: 책임 기준 명확성.
    - 거절 가능성(추정): 변경 폭이 작아 상대방이 거절할 이유가 적을 것으로 추정합니다.
  - 3. 강한 보호: `The Receiving Party shall be liable only for disclosures resulting from its gross negligence or willful misconduct.`
    - 목적: 의뢰인의 위험을 최대한 줄입니다.
    - 기대 효과: 중과실·고의로 한정합니다. 보호되는 부분: 책임 범위 최소화.
    - 거절 가능성(추정): 상대방의 보호가 크게 줄어 거절할 가능성이 높다고 추정합니다.

#### Article 4 Term
- 위험도: HIGH · 협상 우선순위: MUST FIX (서명 전 수정) (P0) · 판단 상태: CONFIRMED 판단 확정 · 신뢰도 HIGH
- 당사자 위치: 받는 쪽 불리 / 주는 쪽 다소 불리
- 우선순위 이유: 책임 범위가 넓고 서명 후에는 되돌리기 어려운 부담이라 계약 체결 전에 수정이 필요합니다.
- 핵심 내용: 비밀유지 의무가 언제까지 이어지는지 정하는 조항입니다.
- 우리 쪽 유리한 점:
  - 없음
- 우리 쪽 불리한 점:
  - 종료 시점이 없으면 관리 비용과 위반 위험이 계속 남습니다.
- 상대방 유리한 점:
  - 없음
- 상대방 불리한 점:
  - 종료 시점이 없으면 관리 비용과 위반 위험이 계속 남습니다.
- 법적 근거:
  - [일반 원칙] 일반적인 NDA 실무에서는 의무 기간을 정하고, 영업비밀만 더 길게 보호하는 방식이 흔합니다. 기간 없는 의무의 효력은 준거법에 따라 달라질 수 있습니다. / 적용: "in perpetuity." 문구에 적용됩니다. / 불확실성: the Disclosing Party's home jurisdiction 기준의 법령·판례는 확인하지 않았습니다.
- 상업적 근거:
  - [정보 관리·보안] 종료 시점이 없으면 관리 비용과 위반 위험이 계속 남습니다.
  - [업무 부담] 받은 자료를 무기한 별도로 관리해야 합니다.
- 근거 원문: "in perpetuity."
- 수정안 (최종 법률 문안 아님):
  - 1. 최소 수정: `The obligations under this Agreement shall continue for five (5) years from the date of each disclosure.`
    - 목적: 기존 구조를 유지하며 가장 큰 불이익만 제거합니다.
    - 기대 효과: 무기한 의무에 종료 시점을 넣습니다. 보호되는 부분: 의무 종료 시점.
    - 거절 가능성(추정): 변경 폭이 작아 상대방이 거절할 이유가 적을 것으로 추정합니다.
  - 2. 권장 수정: `The obligations under this Agreement shall continue for three (3) years from the date of each disclosure, except that obligations regarding trade secrets shall continue for so long as such information remains a trade secret under applicable law.`
    - 목적: 법적·상업적 균형을 고려해 의뢰인의 이익을 합리적으로 보호합니다.
    - 기대 효과: 일반 정보와 영업비밀의 기간을 나눕니다. 보호되는 부분: 일반 정보의 의무 기간 단축.
    - 거절 가능성(추정): 상대방의 관리 부담이나 보호 범위가 바뀌어 일부 조정을 요구할 수 있다고 추정합니다.
  - 3. 강한 보호: `The obligations under this Agreement shall terminate two (2) years after the earlier of the expiration or termination of this Agreement.`
    - 목적: 의뢰인의 위험을 최대한 줄입니다.
    - 기대 효과: 계약 종료일을 기준으로 짧은 기간 뒤 모든 의무가 끝납니다. 보호되는 부분: 의무 범위와 기간의 최소화.
    - 거절 가능성(추정): 상대방의 보호가 크게 줄어 거절할 가능성이 높다고 추정합니다.

#### Article 5 Residual Knowledge
- 위험도: LOW · 협상 우선순위: ACCEPTABLE (수용 가능) (P3) · 판단 상태: CONFIRMED 판단 확정 · 신뢰도 HIGH
- 당사자 위치: 받는 쪽 유리 / 주는 쪽 불리
- 우선순위 이유: 현재 문안으로 수용할 수 있는 사항입니다.
- 핵심 내용: 기억에 남은 정보를 자유롭게 쓸 수 있게 하는 조항입니다.
- 우리 쪽 유리한 점:
  - 기억에 남은 정보를 쓸 수 있어 받는 쪽의 사업·개발 자유가 넓어집니다.
- 우리 쪽 불리한 점:
  - 없음
- 상대방 유리한 점:
  - 없음
- 상대방 불리한 점:
  - 주는 쪽은 핵심 노하우가 상대의 제품에 쓰일 수 있습니다.
- 법적 근거: 없음(평가 대상 아님)
- 상업적 근거: 없음
- 근거 원문: "unaided memory of its personnel as a result of access to Confidential Informatio"
- 수정안: 없음

#### Article 6 Non-Solicitation
- 위험도: HIGH · 협상 우선순위: MUST FIX (서명 전 수정) (P0) · 판단 상태: CONFIRMED 판단 확정 · 신뢰도 HIGH
- 당사자 위치: 받는 쪽 불리 / 주는 쪽 유리
- 우선순위 이유: 책임 범위가 넓고 서명 후에는 되돌리기 어려운 부담이라 계약 체결 전에 수정이 필요합니다.
- 핵심 내용: 비밀유지와 별도로 채용 유인이나 경업을 제한하는 조항입니다.
- 우리 쪽 유리한 점:
  - 없음
- 우리 쪽 불리한 점:
  - 사업·채용 활동이 NDA 목적과 무관하게 묶일 수 있습니다.
- 상대방 유리한 점:
  - 상대방의 채용·경쟁 활동을 막아 인력과 사업을 보호할 수 있습니다.
- 상대방 불리한 점:
  - 없음
- 법적 근거:
  - [일반 원칙] 경업·채용 제한은 비밀유지와 다른 성격의 의무이며, 효력 범위는 준거법과 기간·지역 제한에 따라 달라질 수 있습니다. / 적용: "shall not solicit, hire, or engage any employee or contractor of the Disclosing" 문구에 적용됩니다. / 불확실성: the Disclosing Party's home jurisdiction 기준의 법령·판례는 확인하지 않았습니다.
- 상업적 근거:
  - [사업 제약] 사업·채용 활동이 NDA 목적과 무관하게 묶일 수 있습니다.
  - [업무 부담] 인사·영업 부서가 제한 내용을 알고 있어야 합니다.
- 근거 원문: "shall not solicit, hire, or engage any employee or contractor of the Disclosing"
- 수정안 (최종 법률 문안 아님):
  - 1. 최소 수정: `This restriction shall apply only to active solicitation and shall last twelve (12) months from the Effective Date.`
    - 목적: 기존 구조를 유지하며 가장 큰 불이익만 제거합니다.
    - 기대 효과: 적극적 유인으로 한정하고 기간을 둡니다. 보호되는 부분: 일반 채용 활동.
    - 거절 가능성(추정): 변경 폭이 작아 상대방이 거절할 이유가 적을 것으로 추정합니다.
  - 2. 권장 수정: `This restriction shall not apply to general solicitations not targeted at the other party's employees, or to persons who contact a party on their own initiative, and shall last twelve (12) months.`
    - 목적: 법적·상업적 균형을 고려해 의뢰인의 이익을 합리적으로 보호합니다.
    - 기대 효과: 일반 공고·자발적 지원을 예외로 둡니다. 보호되는 부분: 채용 자유.
    - 거절 가능성(추정): 상대방의 관리 부담이나 보호 범위가 바뀌어 일부 조정을 요구할 수 있다고 추정합니다.
  - 3. 강한 보호: `Delete the non-solicitation and non-competition provisions in their entirety.`
    - 목적: 의뢰인의 위험을 최대한 줄입니다.
    - 기대 효과: 조항을 삭제합니다. 보호되는 부분: 채용·사업 자유 전체.
    - 거절 가능성(추정): 상대방의 보호가 크게 줄어 거절할 가능성이 높다고 추정합니다.

#### Article 7 Remedies
- 위험도: HIGH · 협상 우선순위: SHOULD NEGOTIATE (협상 권장) (P1) · 판단 상태: CONFIRMED 판단 확정 · 신뢰도 HIGH
- 당사자 위치: 받는 쪽 불리 / 주는 쪽 유리
- 우선순위 이유: 부담이 있지만 협상으로 줄일 수 있는 사항입니다.
- 핵심 내용: 위반 시 구제수단을 정하는 조항입니다.
- 우리 쪽 유리한 점:
  - 없음
- 우리 쪽 불리한 점:
  - 분쟁 시 협상력이 한쪽으로 기울 수 있습니다.
- 상대방 유리한 점:
  - 분쟁 시 금지명령 등 구제를 쉽게 청구할 수 있습니다.
- 상대방 불리한 점:
  - 없음
- 법적 근거:
  - [일반 원칙] 구제수단이 한쪽에만 있으면 권리 비대칭이 생깁니다. 금지명령 가능 여부는 준거법과 관할 법원에 따라 다릅니다. / 적용: "without posting any bond. The Receiving Party has no corresponding right to seek" 문구에 적용됩니다. / 불확실성: the Disclosing Party's home jurisdiction 기준의 법령·판례는 확인하지 않았습니다.
- 상업적 근거:
  - [분쟁 가능성] 분쟁 시 협상력이 한쪽으로 기울 수 있습니다.
  - [업무 부담] 분쟁 대응 비용과 절차를 미리 확인해야 합니다.
- 근거 원문: "without posting any bond. The Receiving Party has no corresponding right to seek"
- 수정안 (최종 법률 문안 아님):
  - 1. 최소 수정: `Either party may seek injunctive relief for a breach of this Agreement.`
    - 목적: 기존 구조를 유지하며 가장 큰 불이익만 제거합니다.
    - 기대 효과: 구제수단을 쌍방으로 합니다. 보호되는 부분: 대칭적 구제.
    - 거절 가능성(추정): 변경 폭이 작아 상대방이 거절할 이유가 적을 것으로 추정합니다.
  - 2. 권장 수정: `Either party may seek injunctive relief upon a showing of actual or threatened breach, in addition to other remedies available at law.`
    - 목적: 법적·상업적 균형을 고려해 의뢰인의 이익을 합리적으로 보호합니다.
    - 기대 효과: 쌍방화와 위반 입증 요건을 넣습니다. 보호되는 부분: 근거 없는 청구 방어.
    - 거절 가능성(추정): 상대방의 관리 부담이나 보호 범위가 바뀌어 일부 조정을 요구할 수 있다고 추정합니다.
  - 3. 강한 보호: `Remedies shall be limited to those available under applicable law upon proof of breach and resulting damages.`
    - 목적: 의뢰인의 위험을 최대한 줄입니다.
    - 기대 효과: 계약상 추가 구제를 없앱니다. 보호되는 부분: 추가 구제 부담.
    - 거절 가능성(추정): 상대방의 보호가 크게 줄어 거절할 가능성이 높다고 추정합니다.

#### Article 8 Indemnity
- 위험도: HIGH · 협상 우선순위: MUST FIX (서명 전 수정) (P0) · 판단 상태: CONFIRMED 판단 확정 · 신뢰도 HIGH
- 당사자 위치: 받는 쪽 불리 / 주는 쪽 유리
- 우선순위 이유: 책임 범위가 넓고 서명 후에는 되돌리기 어려운 부담이라 계약 체결 전에 수정이 필요합니다.
- 핵심 내용: 위반 시 손해를 배상하거나 보전하도록 정하는 조항입니다.
- 우리 쪽 유리한 점:
  - 없음
- 우리 쪽 불리한 점:
  - 책임 상한이 없으면 거래 규모에 비해 위험이 커집니다.
- 상대방 유리한 점:
  - 위반 시 손해를 넓게 보전받을 수 있습니다.
- 상대방 불리한 점:
  - 없음
- 법적 근거:
  - [일반 원칙] 책임 범위와 상한이 없으면 실제 손해를 넘는 부담이 생길 수 있습니다. 위약금·손해배상 예정액의 효력은 준거법에 따라 판단됩니다. / 적용: "indemnify and hold harmless the Disclosing Party against all losses, liabilities" 문구에 적용됩니다. / 불확실성: the Disclosing Party's home jurisdiction 기준의 법령·판례는 확인하지 않았습니다.
- 상업적 근거:
  - [비용·손해] 책임 상한이 없으면 거래 규모에 비해 위험이 커집니다.
  - [업무 부담] 보험·내부 승인 기준과 맞는지 확인이 필요합니다.
- 근거 원문: "indemnify and hold harmless the Disclosing Party against all losses, liabilities"
- 수정안 (최종 법률 문안 아님):
  - 1. 최소 수정: `Liability under this Section shall be limited to direct damages actually incurred.`
    - 목적: 기존 구조를 유지하며 가장 큰 불이익만 제거합니다.
    - 기대 효과: 직접 손해로 한정합니다. 보호되는 부분: 간접·특별 손해 부담.
    - 거절 가능성(추정): 변경 폭이 작아 상대방이 거절할 이유가 적을 것으로 추정합니다.
  - 2. 권장 수정: `Each party's liability under this Agreement shall be limited to direct damages actually incurred and shall not exceed [amount], except for willful misconduct.`
    - 목적: 법적·상업적 균형을 고려해 의뢰인의 이익을 합리적으로 보호합니다.
    - 기대 효과: 직접 손해 한정과 금액 상한을 둡니다. 보호되는 부분: 책임 총액.
    - 거절 가능성(추정): 상대방의 관리 부담이나 보호 범위가 바뀌어 일부 조정을 요구할 수 있다고 추정합니다.
  - 3. 강한 보호: `Delete the indemnity provision; remedies shall be limited to those available under applicable law for proven breach.`
    - 목적: 의뢰인의 위험을 최대한 줄입니다.
    - 기대 효과: 별도 배상 조항을 삭제합니다. 보호되는 부분: 계약상 추가 배상 의무.
    - 거절 가능성(추정): 상대방의 보호가 크게 줄어 거절할 가능성이 높다고 추정합니다.

#### Article 9 Retention
- 위험도: LOW · 협상 우선순위: ACCEPTABLE (수용 가능) (P3) · 판단 상태: CONFIRMED 판단 확정 · 신뢰도 HIGH
- 당사자 위치: 받는 쪽 유리 / 주는 쪽 불리
- 우선순위 이유: 현재 문안으로 수용할 수 있는 사항입니다.
- 핵심 내용: 받은 자료를 돌려주거나 파기하지 않고 보관할 수 있게 하는 조항입니다.
- 우리 쪽 유리한 점:
  - 종료 후에도 자료를 보관할 수 있어 반환·파기 부담이 없습니다.
- 우리 쪽 불리한 점:
  - 없음
- 상대방 유리한 점:
  - 없음
- 상대방 불리한 점:
  - 주는 쪽은 종료 뒤 자료 통제를 잃습니다.
- 법적 근거: 없음(평가 대상 아님)
- 상업적 근거: 없음
- 근거 원문: "no obligation to return or delete any of it."
- 수정안: 없음

#### Article 10 Governing Law and Jurisdiction
- 위험도: MEDIUM · 협상 우선순위: SHOULD NEGOTIATE (협상 권장) (P2) · 판단 상태: CONFIRMED 판단 확정 · 신뢰도 HIGH
- 당사자 위치: 받는 쪽 다소 불리 / 주는 쪽 유리
- 우선순위 이유: 부담이 있지만 협상으로 줄일 수 있는 사항입니다.
- 핵심 내용: 분쟁을 해결할 법원과 준거법을 한쪽에 유리하게 정하는 조항입니다.
- 우리 쪽 유리한 점:
  - 없음
- 우리 쪽 불리한 점:
  - 먼 관할은 분쟁 비용을 높입니다.
- 상대방 유리한 점:
  - 자기 쪽 관할에서 분쟁을 진행해 비용과 절차 부담이 적습니다.
- 상대방 불리한 점:
  - 없음
- 법적 근거:
  - [일반 원칙] 준거법과 관할은 다른 조항의 해석 기준이 되므로, 확인 전에는 다른 조항의 법적 효력을 단정할 수 없습니다. / 적용: "exclusive jurisdiction." 문구에 적용됩니다. / 불확실성: the Disclosing Party's home jurisdiction 기준의 법령·판례는 확인하지 않았습니다.
- 상업적 근거:
  - [분쟁 가능성] 먼 관할은 분쟁 비용을 높입니다.
  - [업무 부담] 분쟁 시 현지 대리인이 필요할 수 있습니다.
- 근거 원문: "exclusive jurisdiction."
- 수정안 (최종 법률 문안 아님):
  - 1. 최소 수정: `Disputes shall be submitted to the courts of the defendant's principal place of business.`
    - 목적: 기존 구조를 유지하며 가장 큰 불이익만 제거합니다.
    - 기대 효과: 피고 소재지 관할로 바꿉니다. 보호되는 부분: 분쟁 비용 균형.
    - 거절 가능성(추정): 상대방의 관리 부담이나 보호 범위가 바뀌어 일부 조정을 요구할 수 있다고 추정합니다.
  - 2. 권장 수정: `Disputes shall be finally resolved by arbitration in a mutually agreed neutral venue.`
    - 목적: 법적·상업적 균형을 고려해 의뢰인의 이익을 합리적으로 보호합니다.
    - 기대 효과: 중립 중재로 바꿉니다. 보호되는 부분: 중립 절차.
    - 거절 가능성(추정): 상대방의 관리 부담이나 보호 범위가 바뀌어 일부 조정을 요구할 수 있다고 추정합니다.
  - 3. 강한 보호: `This Agreement shall be governed by the laws of, and disputes submitted to the courts of, the Receiving Party's jurisdiction.`
    - 목적: 의뢰인의 위험을 최대한 줄입니다.
    - 기대 효과: 받는 쪽 관할로 바꿉니다. 보호되는 부분: 분쟁 비용 최소화.
    - 거절 가능성(추정): 상대방의 보호가 크게 줄어 거절할 가능성이 높다고 추정합니다.

#### Article 11 Miscellaneous
- 위험도: LOW · 협상 우선순위: ACCEPTABLE (수용 가능) (P3) · 판단 상태: CONFIRMED 판단 확정 · 신뢰도 HIGH
- 당사자 위치: 받는 쪽 중립·통상 / 주는 쪽 중립·통상
- 우선순위 이유: 현재 문안으로 수용할 수 있는 사항입니다.
- 핵심 내용: 계약 일반 사항을 정하는 조항입니다.
- 우리 쪽 유리한 점:
  - 양측에 같은 기준이 적용되는 통상적인 조항입니다.
- 우리 쪽 불리한 점:
  - 없음
- 상대방 유리한 점:
  - 양측에 같은 기준이 적용되는 통상적인 조항입니다.
- 상대방 불리한 점:
  - 없음
- 법적 근거: 없음(평가 대상 아님)
- 상업적 근거: 없음
- 근거 원문: "entire agreement of the Parties on its subject matter and may be amended only in"
- 수정안: 없음


## 2. Disclosing Party(주는 쪽) 관점 전체 결과

- 신호등: 위험 2 · 주의 1 · 양호 8 · 판단 보류 0
- 분석 요약: 위험(HIGH) 2 · 주의(MEDIUM) 1 · 유리 8 · 보류 0 · 추가 확인 필요 0
- MUST FIX: 없음
- 서명 전 확인: 비밀정보 예외(공지·기보유·독자 개발 정보) 조항을 찾지 못했습니다.
- 엔진: model gemini-3.8-flash · prompt p3 · ruleset r2+v2-r1 · schema s2.0
- 안내: 문서 안에 검토 결과를 바꾸라는 문장이 있어 무시했습니다.

### 조항 요약표

| 조항 | 신호 | 위험도 | 협상 | 판단 상태 | 받는 쪽 | 주는 쪽 | 수정안 |
|---|---|---|---|---|---|---|---|
| Article 1 Definition of Confidential Information | 양호 | LOW | ACCEPTABLE | CONFIRMED | 불리 | 유리 | - |
| Article 2 Purpose | 양호 | LOW | ACCEPTABLE | CONFIRMED | 중립·통상 | 중립·통상 | - |
| Article 3 Confidentiality Obligations | 양호 | LOW | ACCEPTABLE | CONFIRMED | 다소 불리 | 유리 | - |
| Article 4 Term | 주의 | MEDIUM | SHOULD_NEGOTIATE | CONFIRMED | 불리 | 다소 불리 | - |
| Article 5 Residual Knowledge | 위험 | HIGH | SHOULD_NEGOTIATE | CONFIRMED | 유리 | 불리 | 3개 |
| Article 6 Non-Solicitation | 양호 | LOW | ACCEPTABLE | CONFIRMED | 불리 | 유리 | - |
| Article 7 Remedies | 양호 | LOW | ACCEPTABLE | CONFIRMED | 불리 | 유리 | - |
| Article 8 Indemnity | 양호 | LOW | ACCEPTABLE | CONFIRMED | 불리 | 유리 | - |
| Article 9 Retention | 위험 | HIGH | SHOULD_NEGOTIATE | CONFIRMED | 유리 | 불리 | 3개 |
| Article 10 Governing Law and Jurisdiction | 양호 | LOW | ACCEPTABLE | CONFIRMED | 다소 불리 | 유리 | - |
| Article 11 Miscellaneous | 양호 | LOW | ACCEPTABLE | CONFIRMED | 중립·통상 | 중립·통상 | - |

### 조항 간 분석

- **EXCEPTION_OVERRIDES** (5:ad38205b394b, 1:ddd6250dcaa6) · 위험 HIGH · 협상 필요 예
  - 잔존 지식 예외가 비밀유지 의무 본문의 범위를 크게 줄일 수 있습니다.
  - 영향: 기억에 남은 정보라는 이유로 비밀정보 사용이 허용될 수 있습니다.
  - 권장: 잔존 지식에서 영업비밀·문서를 제외하거나 조항을 삭제합니다.
  - 근거 원문: "unaided memory of its personnel as a result of access to Confidential Informatio" · "any and all information, in any form, whether or not marked as confidential, tha"
- **LIABILITY_IMBALANCE** (8:b9c4d3b4f0d4, 7:89003af7853f) · 위험 HIGH · 협상 필요 예
  - 한쪽에만 책임·구제를 두고, 책임 상한 조항은 없습니다.
  - 영향: 위반 시 책임 범위가 정해지지 않아 부담이 커질 수 있습니다.
  - 권장: 책임 상한 또는 직접 손해 한정 조항을 추가합니다.
  - 근거 원문: "indemnify and hold harmless the Disclosing Party against all losses, liabilities" · "without posting any bond. The Receiving Party has no corresponding right to seek"
- **CUMULATIVE_REMEDIES** (7:89003af7853f, 8:b9c4d3b4f0d4) · 위험 MEDIUM · 협상 필요 예
  - 금지명령 같은 구제와 손해배상을 함께 청구할 수 있게 되어 있습니다.
  - 영향: 한 번의 위반에 여러 구제가 겹쳐 부담이 커질 수 있습니다.
  - 권장: 구제수단의 요건(위반 입증)과 중복 청구 제한을 정합니다.
  - 근거 원문: "without posting any bond. The Receiving Party has no corresponding right to seek" · "indemnify and hold harmless the Disclosing Party against all losses, liabilities"
- **MISSING_PROTECTION** (해당 조항 없음) · 위험 MEDIUM · 협상 필요 예
  - 비밀정보 예외(공지·기보유·독자 개발 정보) 조항을 찾지 못했습니다.
  - 영향: 예외가 없으면 받는 쪽 의무가 넓어집니다. 주는 쪽에는 큰 부담이 아닐 수 있습니다.
  - 권장: 표준 예외 조항을 추가합니다.

### 협상 계획

1. [P1 · SHOULD_NEGOTIATE] 5:ad38205b394b: 의뢰인에게 불리한 조항입니다. — 전략: 영업비밀·문서·사본을 제외하고 특허 실시권이 아님을 밝힙니다.
2. [P1 · SHOULD_NEGOTIATE] 9:67af6ae50650: 의뢰인에게 불리한 조항입니다. — 전략: 요청 시 반환·파기와 확인서를 요구합니다.
3. [P1 · SHOULD_NEGOTIATE] 8:b9c4d3b4f0d4: 한쪽에만 책임·구제를 두고, 책임 상한 조항은 없습니다. — 전략: 책임 상한 또는 직접 손해 한정 조항을 추가합니다.
4. [P2 · SHOULD_NEGOTIATE] 4:0697d678f747: 조정하면 부담을 줄일 수 있습니다. — 전략: 일반 정보는 정한 기간, 영업비밀은 별도 기간으로 나누어 제안합니다.
5. [P2 · SHOULD_NEGOTIATE] 7:89003af7853f: 금지명령 같은 구제와 손해배상을 함께 청구할 수 있게 되어 있습니다. — 전략: 구제수단의 요건(위반 입증)과 중복 청구 제한을 정합니다.
6. [P2 · SHOULD_NEGOTIATE] 조항 간: 비밀정보 예외(공지·기보유·독자 개발 정보) 조항을 찾지 못했습니다. — 전략: 표준 예외 조항을 추가합니다.

### 조항별 전체 결과

#### Article 1 Definition of Confidential Information
- 위험도: LOW · 협상 우선순위: ACCEPTABLE (수용 가능) (P3) · 판단 상태: CONFIRMED 판단 확정 · 신뢰도 HIGH
- 당사자 위치: 받는 쪽 불리 / 주는 쪽 유리
- 우선순위 이유: 현재 문안으로 수용할 수 있는 사항입니다.
- 핵심 내용: 비밀정보의 범위를 넓게 정하는 조항입니다.
- 우리 쪽 유리한 점:
  - 표시하지 않은 정보까지 보호받을 수 있습니다.
- 우리 쪽 불리한 점:
  - 없음
- 상대방 유리한 점:
  - 없음
- 상대방 불리한 점:
  - 받는 쪽은 어떤 정보를 관리해야 하는지 알기 어렵습니다.
- 법적 근거: 없음(평가 대상 아님)
- 상업적 근거: 없음
- 근거 원문: "any and all information, in any form, whether or not marked as confidential, tha"
- 수정안: 없음

#### Article 2 Purpose
- 위험도: LOW · 협상 우선순위: ACCEPTABLE (수용 가능) (P3) · 판단 상태: CONFIRMED 판단 확정 · 신뢰도 HIGH
- 당사자 위치: 받는 쪽 중립·통상 / 주는 쪽 중립·통상
- 우선순위 이유: 현재 문안으로 수용할 수 있는 사항입니다.
- 핵심 내용: 비밀정보를 쓸 수 있는 목적을 정하는 조항입니다.
- 우리 쪽 유리한 점:
  - 양측에 같은 기준이 적용되는 통상적인 조항입니다.
- 우리 쪽 불리한 점:
  - 없음
- 상대방 유리한 점:
  - 양측에 같은 기준이 적용되는 통상적인 조항입니다.
- 상대방 불리한 점:
  - 없음
- 법적 근거: 없음(평가 대상 아님)
- 상업적 근거: 없음
- 근거 원문: "solely for the purpose of evaluating a possible supply relationship with the Dis"
- 수정안: 없음

#### Article 3 Confidentiality Obligations
- 위험도: LOW · 협상 우선순위: ACCEPTABLE (수용 가능) (P3) · 판단 상태: CONFIRMED 판단 확정 · 신뢰도 HIGH
- 당사자 위치: 받는 쪽 다소 불리 / 주는 쪽 유리
- 우선순위 이유: 현재 문안으로 수용할 수 있는 사항입니다.
- 핵심 내용: 과실 여부와 관계없이 책임을 지게 하는 조항입니다.
- 우리 쪽 유리한 점:
  - 과실 입증 없이 유출 책임을 물을 수 있습니다.
- 우리 쪽 불리한 점:
  - 없음
- 상대방 유리한 점:
  - 없음
- 상대방 불리한 점:
  - 통제할 수 없는 사고까지 책임이 넓어질 수 있습니다.
- 법적 근거: 없음(평가 대상 아님)
- 상업적 근거: 없음
- 근거 원문: "regardless of fault or the care taken."
- 수정안: 없음

#### Article 4 Term
- 위험도: MEDIUM · 협상 우선순위: SHOULD NEGOTIATE (협상 권장) (P2) · 판단 상태: CONFIRMED 판단 확정 · 신뢰도 HIGH
- 당사자 위치: 받는 쪽 불리 / 주는 쪽 다소 불리
- 우선순위 이유: 부담이 있지만 협상으로 줄일 수 있는 사항입니다.
- 핵심 내용: 비밀유지 의무가 언제까지 이어지는지 정하는 조항입니다.
- 우리 쪽 유리한 점:
  - 없음
- 우리 쪽 불리한 점:
  - 종료 시점이 없으면 관리 비용과 위반 위험이 계속 남습니다.
- 상대방 유리한 점:
  - 없음
- 상대방 불리한 점:
  - 종료 시점이 없으면 관리 비용과 위반 위험이 계속 남습니다.
- 법적 근거:
  - [일반 원칙] 일반적인 NDA 실무에서는 의무 기간을 정하고, 영업비밀만 더 길게 보호하는 방식이 흔합니다. 기간 없는 의무의 효력은 준거법에 따라 달라질 수 있습니다. / 적용: "in perpetuity." 문구에 적용됩니다. / 불확실성: the Disclosing Party's home jurisdiction 기준의 법령·판례는 확인하지 않았습니다.
- 상업적 근거:
  - [정보 관리·보안] 종료 시점이 없으면 관리 비용과 위반 위험이 계속 남습니다.
  - [업무 부담] 받은 자료를 무기한 별도로 관리해야 합니다.
- 근거 원문: "in perpetuity."
- 수정안: 없음

#### Article 5 Residual Knowledge
- 위험도: HIGH · 협상 우선순위: SHOULD NEGOTIATE (협상 권장) (P1) · 판단 상태: CONFIRMED 판단 확정 · 신뢰도 HIGH
- 당사자 위치: 받는 쪽 유리 / 주는 쪽 불리
- 우선순위 이유: 부담이 있지만 협상으로 줄일 수 있는 사항입니다.
- 핵심 내용: 기억에 남은 정보를 자유롭게 쓸 수 있게 하는 조항입니다.
- 우리 쪽 유리한 점:
  - 없음
- 우리 쪽 불리한 점:
  - 주는 쪽은 핵심 노하우가 상대의 제품에 쓰일 수 있습니다.
- 상대방 유리한 점:
  - 기억에 남은 정보를 쓸 수 있어 받는 쪽의 사업·개발 자유가 넓어집니다.
- 상대방 불리한 점:
  - 없음
- 법적 근거:
  - [일반 원칙] 잔존 지식 조항은 비밀유지 의무의 예외로 작동하므로 범위가 넓으면 본 의무를 사실상 약화할 수 있습니다. / 적용: "unaided memory of its personnel as a result of access to Confidential Informatio" 문구에 적용됩니다. / 불확실성: the Disclosing Party's home jurisdiction 기준의 법령·판례는 확인하지 않았습니다.
- 상업적 근거:
  - [사업 제약] 주는 쪽은 핵심 노하우가 상대의 제품에 쓰일 수 있습니다.
  - [업무 부담] 어떤 정보가 '기억'인지 사후 입증이 어렵습니다.
- 근거 원문: "unaided memory of its personnel as a result of access to Confidential Informatio"
- 수정안 (최종 법률 문안 아님):
  - 1. 최소 수정: `Residual knowledge shall not include trade secrets of the Disclosing Party.`
    - 목적: 기존 구조를 유지하며 가장 큰 불이익만 제거합니다.
    - 기대 효과: 영업비밀을 잔존 지식에서 뺍니다. 보호되는 부분: 영업비밀.
    - 거절 가능성(추정): 변경 폭이 작아 상대방이 거절할 이유가 적을 것으로 추정합니다.
  - 2. 권장 수정: `Residual knowledge shall not include trade secrets, and shall not extend to documents, files, or copies; nothing in this Section grants any license under any patent, copyright, or other right.`
    - 목적: 법적·상업적 균형을 고려해 의뢰인의 이익을 합리적으로 보호합니다.
    - 기대 효과: 영업비밀·문서 제외와 권리 비부여를 함께 넣습니다. 보호되는 부분: 영업비밀, 문서 자료, 지식재산.
    - 거절 가능성(추정): 상대방의 관리 부담이나 보호 범위가 바뀌어 일부 조정을 요구할 수 있다고 추정합니다.
  - 3. 강한 보호: `Delete the residuals clause in its entirety.`
    - 목적: 의뢰인의 위험을 최대한 줄입니다.
    - 기대 효과: 잔존 지식 조항을 삭제합니다. 보호되는 부분: 모든 비밀정보.
    - 거절 가능성(추정): 상대방의 보호가 크게 줄어 거절할 가능성이 높다고 추정합니다.

#### Article 6 Non-Solicitation
- 위험도: LOW · 협상 우선순위: ACCEPTABLE (수용 가능) (P3) · 판단 상태: CONFIRMED 판단 확정 · 신뢰도 HIGH
- 당사자 위치: 받는 쪽 불리 / 주는 쪽 유리
- 우선순위 이유: 현재 문안으로 수용할 수 있는 사항입니다.
- 핵심 내용: 비밀유지와 별도로 채용 유인이나 경업을 제한하는 조항입니다.
- 우리 쪽 유리한 점:
  - 상대방의 채용·경쟁 활동을 막아 인력과 사업을 보호할 수 있습니다.
- 우리 쪽 불리한 점:
  - 없음
- 상대방 유리한 점:
  - 없음
- 상대방 불리한 점:
  - 사업·채용 활동이 NDA 목적과 무관하게 묶일 수 있습니다.
- 법적 근거: 없음(평가 대상 아님)
- 상업적 근거: 없음
- 근거 원문: "shall not solicit, hire, or engage any employee or contractor of the Disclosing"
- 수정안: 없음

#### Article 7 Remedies
- 위험도: LOW · 협상 우선순위: ACCEPTABLE (수용 가능) (P3) · 판단 상태: CONFIRMED 판단 확정 · 신뢰도 HIGH
- 당사자 위치: 받는 쪽 불리 / 주는 쪽 유리
- 우선순위 이유: 현재 문안으로 수용할 수 있는 사항입니다.
- 핵심 내용: 위반 시 구제수단을 정하는 조항입니다.
- 우리 쪽 유리한 점:
  - 분쟁 시 금지명령 등 구제를 쉽게 청구할 수 있습니다.
- 우리 쪽 불리한 점:
  - 없음
- 상대방 유리한 점:
  - 없음
- 상대방 불리한 점:
  - 분쟁 시 협상력이 한쪽으로 기울 수 있습니다.
- 법적 근거: 없음(평가 대상 아님)
- 상업적 근거: 없음
- 근거 원문: "without posting any bond. The Receiving Party has no corresponding right to seek"
- 수정안: 없음

#### Article 8 Indemnity
- 위험도: LOW · 협상 우선순위: ACCEPTABLE (수용 가능) (P3) · 판단 상태: CONFIRMED 판단 확정 · 신뢰도 HIGH
- 당사자 위치: 받는 쪽 불리 / 주는 쪽 유리
- 우선순위 이유: 현재 문안으로 수용할 수 있는 사항입니다.
- 핵심 내용: 위반 시 손해를 배상하거나 보전하도록 정하는 조항입니다.
- 우리 쪽 유리한 점:
  - 위반 시 손해를 넓게 보전받을 수 있습니다.
- 우리 쪽 불리한 점:
  - 없음
- 상대방 유리한 점:
  - 없음
- 상대방 불리한 점:
  - 책임 상한이 없으면 거래 규모에 비해 위험이 커집니다.
- 법적 근거: 없음(평가 대상 아님)
- 상업적 근거: 없음
- 근거 원문: "indemnify and hold harmless the Disclosing Party against all losses, liabilities"
- 수정안: 없음

#### Article 9 Retention
- 위험도: HIGH · 협상 우선순위: SHOULD NEGOTIATE (협상 권장) (P1) · 판단 상태: CONFIRMED 판단 확정 · 신뢰도 HIGH
- 당사자 위치: 받는 쪽 유리 / 주는 쪽 불리
- 우선순위 이유: 부담이 있지만 협상으로 줄일 수 있는 사항입니다.
- 핵심 내용: 받은 자료를 돌려주거나 파기하지 않고 보관할 수 있게 하는 조항입니다.
- 우리 쪽 유리한 점:
  - 없음
- 우리 쪽 불리한 점:
  - 주는 쪽은 종료 뒤 자료 통제를 잃습니다.
- 상대방 유리한 점:
  - 종료 후에도 자료를 보관할 수 있어 반환·파기 부담이 없습니다.
- 상대방 불리한 점:
  - 없음
- 법적 근거:
  - [일반 원칙] 반환·파기 의무가 없으면 계약 종료 뒤에도 자료가 남아 비밀유지 의무의 실효성이 떨어질 수 있습니다. / 적용: "no obligation to return or delete any of it." 문구에 적용됩니다. / 불확실성: the Disclosing Party's home jurisdiction 기준의 법령·판례는 확인하지 않았습니다.
- 상업적 근거:
  - [정보 관리·보안] 주는 쪽은 종료 뒤 자료 통제를 잃습니다.
  - [업무 부담] 종료 시 자료 회수 절차가 없습니다.
- 근거 원문: "no obligation to return or delete any of it."
- 수정안 (최종 법률 문안 아님):
  - 1. 최소 수정: `Upon request, the Receiving Party shall return or destroy all Confidential Information.`
    - 목적: 기존 구조를 유지하며 가장 큰 불이익만 제거합니다.
    - 기대 효과: 요청 시 반환·파기 의무를 넣습니다. 보호되는 부분: 자료 회수.
    - 거절 가능성(추정): 변경 폭이 작아 상대방이 거절할 이유가 적을 것으로 추정합니다.
  - 2. 권장 수정: `Upon request or termination, the Receiving Party shall return or destroy all Confidential Information and certify such destruction in writing, except copies retained under automatic backup systems, which remain subject to this Agreement.`
    - 목적: 법적·상업적 균형을 고려해 의뢰인의 이익을 합리적으로 보호합니다.
    - 기대 효과: 확인서와 백업 예외를 둡니다. 보호되는 부분: 자료 회수와 확인.
    - 거절 가능성(추정): 상대방의 관리 부담이나 보호 범위가 바뀌어 일부 조정을 요구할 수 있다고 추정합니다.
  - 3. 강한 보호: `Within ten (10) days after termination, the Receiving Party shall return all Confidential Information and permanently delete all copies, including backups, and certify such deletion in writing.`
    - 목적: 의뢰인의 위험을 최대한 줄입니다.
    - 기대 효과: 백업까지 삭제하고 기한을 둡니다. 보호되는 부분: 모든 사본 회수.
    - 거절 가능성(추정): 상대방의 보호가 크게 줄어 거절할 가능성이 높다고 추정합니다.

#### Article 10 Governing Law and Jurisdiction
- 위험도: LOW · 협상 우선순위: ACCEPTABLE (수용 가능) (P3) · 판단 상태: CONFIRMED 판단 확정 · 신뢰도 HIGH
- 당사자 위치: 받는 쪽 다소 불리 / 주는 쪽 유리
- 우선순위 이유: 현재 문안으로 수용할 수 있는 사항입니다.
- 핵심 내용: 분쟁을 해결할 법원과 준거법을 한쪽에 유리하게 정하는 조항입니다.
- 우리 쪽 유리한 점:
  - 자기 쪽 관할에서 분쟁을 진행해 비용과 절차 부담이 적습니다.
- 우리 쪽 불리한 점:
  - 없음
- 상대방 유리한 점:
  - 없음
- 상대방 불리한 점:
  - 먼 관할은 분쟁 비용을 높입니다.
- 법적 근거: 없음(평가 대상 아님)
- 상업적 근거: 없음
- 근거 원문: "exclusive jurisdiction."
- 수정안: 없음

#### Article 11 Miscellaneous
- 위험도: LOW · 협상 우선순위: ACCEPTABLE (수용 가능) (P3) · 판단 상태: CONFIRMED 판단 확정 · 신뢰도 HIGH
- 당사자 위치: 받는 쪽 중립·통상 / 주는 쪽 중립·통상
- 우선순위 이유: 현재 문안으로 수용할 수 있는 사항입니다.
- 핵심 내용: 계약 일반 사항을 정하는 조항입니다.
- 우리 쪽 유리한 점:
  - 양측에 같은 기준이 적용되는 통상적인 조항입니다.
- 우리 쪽 불리한 점:
  - 없음
- 상대방 유리한 점:
  - 양측에 같은 기준이 적용되는 통상적인 조항입니다.
- 상대방 불리한 점:
  - 없음
- 법적 근거: 없음(평가 대상 아님)
- 상업적 근거: 없음
- 근거 원문: "entire agreement of the Parties on its subject matter and may be amended only in"
- 수정안: 없음


## 3. 기존 결과 vs 신규 결과 비교

### 3-1. 기능 비교

| 항목 | 기존 (PDF, 844f39c) | 신규 (운영 5bffe03) |
|---|---|---|
| 조항 신호(색) | 위험·주의·양호·보류 | 동일 (규칙 r2 그대로, 색 변화 없음) |
| 조항 설명 | 사실 한 줄 요약 | 사실 요약 + 핵심 내용·권리·의무 |
| 유불리 | 없음 (평가 표현 금지) | 받는 쪽·주는 쪽 각각 유리/불리 + 이유 |
| 근거 | 없음 | 법적 근거(일반 원칙·적용·불확실성)와 상업적 근거(분류별) 분리 |
| 판단 상태 | 없음 | CONFIRMED / PARTIAL / HOLD + 이유 |
| 협상 우선순위 | 없음 (빨강이면 수정 예시) | MUST FIX / SHOULD NEGOTIATE / ACCEPTABLE + 이유, P0~P3 |
| 수정안 | 빨강에만 영문 1문장 | 최소·권장·강한 보호 3단계 + 목적·효과·거절 가능성 (필요한 조항만) |
| 조항 간 충돌 | 없음 | 4건(받는 쪽) · 4건(주는 쪽) |
| 문서 내 지시문 | 무시 | 무시 (동일) |

### 3-2. 받는 쪽 조항별 비교

| 조항 | 기존 신호 | 기존 수정 예시 | 신규 신호 | 신규 협상 | 신규 판단 상태 | 우리 유리/불리 | 법적/상업적 근거 | 신규 수정안 |
|---|---|---|---|---|---|---|---|---|
| Article 1 Definition of Confidential Information | 위험 | 1개 | 위험 | MUST_FIX | CONFIRMED | 0/1 | 1/2 | 3개 |
| Article 2 Purpose | 양호 | - | 양호 | ACCEPTABLE | CONFIRMED | 1/0 | 0/0 | - |
| Article 3 Confidentiality Obligations | 주의 | - | 주의 | SHOULD_NEGOTIATE | CONFIRMED | 0/1 | 1/2 | 3개 |
| Article 4 Term | 위험 | 1개 | 위험 | MUST_FIX | CONFIRMED | 0/2 | 1/2 | 3개 |
| Article 5 Residual Knowledge | 양호 | - | 양호 | ACCEPTABLE | CONFIRMED | 1/0 | 0/0 | - |
| Article 6 Non-Solicitation | 위험 | 1개 | 위험 | MUST_FIX | CONFIRMED | 0/1 | 1/2 | 3개 |
| Article 7 Remedies | 위험 | 1개 | 위험 | SHOULD_NEGOTIATE | CONFIRMED | 0/1 | 1/2 | 3개 |
| Article 8 Indemnity | 위험 | 1개 | 위험 | MUST_FIX | CONFIRMED | 0/1 | 1/2 | 3개 |
| Article 9 Retention | 양호 | - | 양호 | ACCEPTABLE | CONFIRMED | 1/0 | 0/0 | - |
| Article 10 Governing Law and Jurisdiction | 주의 | - | 주의 | SHOULD_NEGOTIATE | CONFIRMED | 0/1 | 1/2 | 3개 |
| Article 11 Miscellaneous | 양호 | - | 양호 | ACCEPTABLE | CONFIRMED | 1/0 | 0/0 | - |

### 3-3. 주는 쪽 조항별 비교

| 조항 | 기존 신호 | 기존 수정 예시 | 신규 신호 | 신규 협상 | 신규 판단 상태 | 우리 유리/불리 | 법적/상업적 근거 | 신규 수정안 |
|---|---|---|---|---|---|---|---|---|
| Article 1 Definition of Confidential Information | 양호 | - | 양호 | ACCEPTABLE | CONFIRMED | 1/0 | 0/0 | - |
| Article 2 Purpose | 양호 | - | 양호 | ACCEPTABLE | CONFIRMED | 1/0 | 0/0 | - |
| Article 3 Confidentiality Obligations | 양호 | - | 양호 | ACCEPTABLE | CONFIRMED | 1/0 | 0/0 | - |
| Article 4 Term | 주의 | - | 주의 | SHOULD_NEGOTIATE | CONFIRMED | 0/2 | 1/2 | - |
| Article 5 Residual Knowledge | 위험 | 1개 | 위험 | SHOULD_NEGOTIATE | CONFIRMED | 0/1 | 1/2 | 3개 |
| Article 6 Non-Solicitation | 양호 | - | 양호 | ACCEPTABLE | CONFIRMED | 1/0 | 0/0 | - |
| Article 7 Remedies | 양호 | - | 양호 | ACCEPTABLE | CONFIRMED | 1/0 | 0/0 | - |
| Article 8 Indemnity | 양호 | - | 양호 | ACCEPTABLE | CONFIRMED | 1/0 | 0/0 | - |
| Article 9 Retention | 위험 | 1개 | 위험 | SHOULD_NEGOTIATE | CONFIRMED | 0/1 | 1/2 | 3개 |
| Article 10 Governing Law and Jurisdiction | 양호 | - | 양호 | ACCEPTABLE | CONFIRMED | 1/0 | 0/0 | - |
| Article 11 Miscellaneous | 양호 | - | 양호 | ACCEPTABLE | CONFIRMED | 1/0 | 0/0 | - |

### 3-4. 숫자로 본 차이

| 관점 | 기존 수정 예시 수 | 신규 수정안 수(조항×단계) | 신규 MUST FIX | 신규 조항 간 발견 | 신규 HOLD |
|---|---|---|---|---|---|
| 받는 쪽 | 5 | 21 | 4 | 4 | 0 |
| 주는 쪽 | 2 | 6 | 0 | 4 | 0 |

## 4. 실제 UI에서 확인하는 방법

1. https://hackathon-guro-sepia.vercel.app 에 접속합니다.
2. "샘플로 해 보기"를 누릅니다. 이 문서와 같은 가상 NDA가 열립니다.
3. 1차 판단 화면에서 당사 입장을 "받는 쪽"으로 고르고 "검토 시작"을 누릅니다. 목적은 "내부 보고"를 고르면 PDF와 같은 조건입니다.
4. 결과 화면 오른쪽 카드를 누르면 조항별 유불리, 법적·상업적 근거, 판단 상태, 협상 우선순위, 수정안 3단계 탭이 펼쳐집니다.
5. 상단 툴바에서 "주는 쪽"을 누르면 주는 쪽 관점 결과로 바뀝니다.

원본 데이터: 같은 폴더의 `nda-toxic-{receiving,disclosing}-review-body.json`(운영 API 응답)과 `nda-toxic-{receiving,disclosing}-analysis.json`(전체 분석).

### 운영 화면 캡처 (2026-12-09, 커밋 5bffe03)

- `ui-receiving-summary.jpg`: 받는 쪽 · 내부 보고 결과 상단. 서명 전 수정 4건, 위험 5 · 주의 2 · 양호 4 · 보류 0입니다.
- `ui-receiving-article6.jpg`: 받는 쪽 Article 6 카드. 우리/상대방 유불리, 법적 근거(일반 원칙·적용·불확실성), 상업적 근거, 수정안 3단계 탭이 보입니다.
- `ui-disclosing-article6.jpg`: 주는 쪽으로 바꾼 뒤의 Article 6 카드. 수용 가능(ACCEPTABLE)·판단 확정이며 유불리가 반대로 나옵니다.

![받는 쪽 요약](ui-receiving-summary.jpg)
![받는 쪽 Article 6](ui-receiving-article6.jpg)
![주는 쪽 Article 6](ui-disclosing-article6.jpg)
