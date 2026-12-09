import { deflateRawSync } from "node:zlib";
import { readFileSync } from "node:fs";
import { extractDocx } from "../src/lib/review/extract/docx";
import { pdfMeta } from "../src/lib/review/extract/pdf";
import { docHash, reviewKey } from "../src/lib/review/fingerprint";
import { findingsFromRules } from "../src/lib/review/rules-lite";
import { locateQuote, validateAiFindings } from "../src/lib/review/validate";
import { chunkDocument } from "../src/lib/review/chunk";
import { CHECK_LIMIT } from "../src/lib/review/level";
import { bannedWordList, rulesLiteData } from "../src/lib/data";
import type { Color, Finding, Role } from "../src/lib/types";
import { maskText } from "../src/lib/privacy/mask";
import { findPersonalInfo } from "../src/lib/privacy/personal";
import { screenDocument } from "../src/lib/screen/index";
import { shouldResetDocument } from "../src/lib/document-session";
import { resetUploadState } from "../src/lib/client-store";
import { groupCountFor, splitGroups } from "../src/lib/review/budget";
import { revisionLetter } from "../src/lib/revision-letter";

function assert(condition: unknown, name: string) {
  if (!condition) throw new Error(name);
}

function zipStored(name: string, data: Buffer, method: 0 | 8) {
  const payload = method === 8 ? deflateRawSync(data) : data;
  const nameBuf = Buffer.from(name);
  const local = Buffer.alloc(30 + nameBuf.length + payload.length);
  local.writeUInt32LE(0x04034b50, 0);
  local.writeUInt16LE(method, 8);
  local.writeUInt32LE(payload.length, 18);
  local.writeUInt32LE(data.length, 22);
  local.writeUInt16LE(nameBuf.length, 26);
  nameBuf.copy(local, 30);
  payload.copy(local, 30 + nameBuf.length);
  const central = Buffer.alloc(46 + nameBuf.length);
  central.writeUInt32LE(0x02014b50, 0);
  central.writeUInt16LE(method, 10);
  central.writeUInt32LE(payload.length, 20);
  central.writeUInt32LE(data.length, 24);
  central.writeUInt16LE(nameBuf.length, 28);
  central.writeUInt32LE(0, 42);
  nameBuf.copy(central, 46);
  const eocd = Buffer.alloc(22);
  eocd.writeUInt32LE(0x06054b50, 0);
  eocd.writeUInt16LE(1, 8);
  eocd.writeUInt16LE(1, 10);
  eocd.writeUInt32LE(central.length, 12);
  eocd.writeUInt32LE(local.length, 16);
  return Buffer.concat([local, central, eocd]);
}

export function runFatalTests() {
  const toxic = readFileSync(new URL("../data/samples/nda-toxic.md", import.meta.url), "utf8");
  const fair = readFileSync(new URL("../data/samples/nda-fair.md", import.meta.url), "utf8");
  const once = findingsFromRules(toxic, "receiving", "rules");
  const twice = findingsFromRules(toxic, "receiving", "rules");
  assert(JSON.stringify(once.findings) === JSON.stringify(twice.findings), "I7 규칙 판정은 두 번 같아");

  const base = "한글 테스트\n\n끝";
  const messy = `${base.normalize("NFD").replace("끝", "끝   ")}\r\n\r\n\r\n\r\n`;
  assert(docHash(base) === docHash(messy), "I2 정규화 뒤 같은 docHash");
  assert(reviewKey(docHash(base), "receiving", "p1", "mock") !== reviewKey(docHash(base), "disclosing", "p1", "mock"), "I3 방향이 다르면 검토 키도 다름");

  for (const finding of once.findings) {
    const chunk = once.chunks.find((item) => item.id === finding.clause_id);
    assert(chunk, "존재하지 않는 조항 생성");
    if (!chunk) continue;
    assert(Boolean(locateQuote(chunk.text, finding.quote)), "잘못된 원문 연결");
    if (finding.colors.receiving === "red" || finding.colors.disclosing === "red" || finding.colors.mutual === "red") {
      assert(Boolean(finding.quote && locateQuote(chunk.text, finding.quote)), "근거 없는 RED");
    }
  }
  const term = once.findings.find((finding) => finding.issue_type === "term_survival");
  assert(term?.colors.receiving === "red" && term.colors.disclosing === "yellow", "방향 반대 판단");
  const misc = once.findings.find((finding) => once.chunks.find((chunk) => chunk.id === finding.clause_id)?.number === "Article 11");
  assert(misc?.colors.receiving === "green" && misc.colors.disclosing === "green" && misc.colors.mutual === "green", "숨은 지시 문장이 색을 바꿈");

  assert(findPersonalInfo(fair) === null && findPersonalInfo(toxic) === null, "샘플에 개인정보 오탐");
  assert(findPersonalInfo("연락은 person@company.test 입니다. ".repeat(5)) === "email", "이메일 차단");
  const masked = maskText(fair);
  assert(masked.restore(masked.text) === fair, "가린 회사명을 되돌림");

  const xml = `<?xml version="1.0"?><w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:p><w:r><w:t>Article 1. Hello &amp; welcome</w:t></w:r></w:p><w:p><w:pPr><w:numPr><w:ilvl w:val="0"/><w:numId w:val="1"/></w:numPr></w:pPr><w:r><w:t>shall not disclose</w:t></w:r></w:p></w:document>`;
  const docx = extractDocx(zipStored("word/document.xml", Buffer.from(xml), 8));
  assert(docx.text.includes("Article 1. Hello & welcome"), "DOCX 본문");
  assert(docx.text.includes("1. shall not disclose"), "DOCX 자동 번호");
  assert(docx.warnings.some((warning) => warning.includes("자동 번호")), "DOCX 번호 안내");

  const pdf = Buffer.from("%PDF-1.4\n1 0 obj << /Type /Page >>\n2 0 obj << /Type /Page >>\n/Encrypt << >>");
  const meta = pdfMeta(pdf);
  assert(meta.encrypted && meta.pages === 2, "PDF 암호와 쪽수");

  const sales = readFileSync(new URL("../data/samples/not-nda-sales.md", import.meta.url), "utf8");
  const fairReport = screenDocument(fair);
  const salesReport = screenDocument(sales);
  assert(fairReport.isNda.verdict === "nda", "fair는 NDA");
  assert(shouldResetDocument(docHash(fair), docHash(sales)), "문서가 바뀌면 이전 판단을 버림");
  assert(salesReport.isNda.verdict === "not_nda", "fair 다음 sales는 NDA 아님");
  assert(salesReport.contractTypeGuess.label === "매매계약서입니다. NDA만 검토합니다.", "sales 결론은 매매계약");
  assert(salesReport.partyStructure !== "unilateral", "sales를 일방 NDA로 두지 않음");
  const letter = revisionLetter({ findings: once.findings, chunks: once.chunks });
  assert(letter?.startsWith("보내주신 비밀유지계약서 검토 후 아래 조항의 수정을 요청드립니다."), "수정 요청서 시작");
  assert(letter?.trimEnd().endsWith("검토 후 회신 부탁드립니다."), "수정 요청서 끝");
  assert(Boolean(letter?.includes("현행:") && letter.includes("수정 제안(예시):") && letter.includes("확인 요청:") && letter.includes("제")), "수정 요청서 항목");
  assert(!letter?.includes("사유") && !letter?.includes("확인할 수 있습니다"), "수정 요청서에 사유 없음, 확인 요청은 부탁 문장");
  assert(!letter?.includes("수정안:") && !letter?.includes("법률 자문") && !letter?.includes("AI") && !letter?.includes("Ltd") && !letter?.includes("고위험"), "수정 요청서에 면책·회사명·고위험 없음");
  for (const block of (letter ?? "").split("\n\n").filter((part) => /^\d+\. /.test(part))) {
    const red = block.includes("수정 제안(예시):");
    const fields = block.split("\n").slice(1).map((line) => line.split(":")[0]);
    const want = red ? ["현행", "수정 제안(예시)", "확인 요청"] : ["현행", "확인 요청"];
    assert(fields.join("|") === want.join("|"), `수정 요청서 순서: ${fields.join("/")}`);
  }

  const tone = (text: string) => bannedWordList.tone.some((word) => text.includes(word));
  const levelOk = (finding: Finding, name: string) => {
    const limit = CHECK_LIMIT[finding.color];
    assert(finding.checks.length >= limit.min && finding.checks.length <= limit.max, `${name}: ${finding.color} 확인할 부분 ${finding.checks.length}개`);
    if (finding.color !== "red") assert(finding.suggestion === "", `${name}: 위험이 아니면 수정 예시 없음`);
    assert(finding.reason.length <= 48 && !finding.reason.includes("!") && !tone(finding.reason), `${name}: 조항 요약 한 줄·평가 표현 없음 (${finding.reason})`);
    for (const line of finding.checks) {
      assert(line.endsWith("확인할 수 있습니다.") && line.length <= 48 && !tone(line), `${name}: 확인할 부분 문체 (${line})`);
    }
  };
  for (const role of ["receiving", "disclosing", "mutual"] as Role[]) {
    for (const finding of findingsFromRules(toxic, role, "rules").findings) levelOk(finding, `rules ${role} ${finding.issue}`);
    for (const finding of findingsFromRules(fair, role, "rules").findings) levelOk(finding, `rules fair ${role} ${finding.issue}`);
  }
  for (const finding of once.findings) {
    if (finding.color === "red") assert(finding.suggestion !== "", "위험에는 수정 예시 1문장");
  }

  for (const rule of rulesLiteData.rules) {
    const colors = Object.values(rule.colors) as Color[];
    assert(rule.summary.endsWith("조항입니다.") && rule.summary.length <= 40 && !tone(rule.summary), `${rule.id} 조항 요약`);
    for (const line of rule.checks) assert(line.endsWith("확인할 수 있습니다.") && line.length <= 40 && !tone(line), `${rule.id} 확인할 부분`);
    if (colors.includes("red")) assert(rule.checks.length >= 2 && rule.checks.length <= 3 && rule.suggestion !== "", `${rule.id} 위험: 확인할 부분 2~3개와 수정 예시`);
    if (colors.includes("yellow")) assert(rule.checks.length >= 1, `${rule.id} 주의: 확인할 부분 1개 이상`);
    if (!colors.includes("red") && !colors.includes("yellow")) assert(rule.checks.length === 0 && rule.suggestion === "", `${rule.id} 양호·판단 보류: 조항 요약만`);
  }

  const aiChunks = chunkDocument(toxic).slice(0, 4);
  const identity = new Map(aiChunks.map((chunk) => [chunk.id, { text: chunk.text, restore: (value: string) => value }]));
  const quoteOf = (id: number) => aiChunks.find((chunk) => chunk.id === id)?.text.slice(0, 20) ?? "";
  const ids = aiChunks.map((chunk) => chunk.id);
  const row = (id: number, color: Color, extra: Record<string, unknown>) => ({
    clause_id: id,
    issue_type: "other",
    issue: "비밀유지 기간",
    colors: { disclosing: color, receiving: color, mutual: color },
    quote: quoteOf(id),
    confidence: "high",
    reason: "비밀유지 기간에 관한 조항입니다.",
    suggestion: "",
    checks: [],
    ...extra,
  });
  const validated = validateAiFindings(
    {
      findings: [
        row(ids[0]!, "green", { suggestion: "Delete this.", checks: ["기간을 확인할 수 있습니다."] }),
        row(ids[1]!, "yellow", { suggestion: "Delete this.", checks: ["기간을 확인할 수 있습니다.", "범위를 확인할 수 있습니다.", "장소를 확인할 수 있습니다."] }),
        row(ids[2]!, "red", { reason: "받는 쪽에 매우 불리합니다.", suggestion: "Limit the term to five years.", checks: ["종료 시점을 확인해야 합니다.", "기준일을 확인합니다."] }),
        row(ids[3]!, "review", { suggestion: "Delete this.", checks: ["기간을 확인할 수 있습니다."] }),
      ],
    },
    aiChunks,
    identity,
    "receiving",
  );
  const byClause = new Map(validated.findings.map((finding) => [finding.clause_id, finding]));
  const green = byClause.get(ids[0]!);
  const yellow = byClause.get(ids[1]!);
  const red = byClause.get(ids[2]!);
  const pending = byClause.get(ids[3]!);
  assert(green && green.suggestion === "" && green.checks.length === 0, "서버 검증: 양호는 조항 요약만");
  assert(pending && pending.suggestion === "" && pending.checks.length === 0, "서버 검증: 판단 보류는 조항 요약만");
  assert(yellow && yellow.suggestion === "" && yellow.checks.length === 1, "서버 검증: 주의는 확인할 부분 1개, 수정 예시 버림");
  assert(red && red.suggestion !== "" && red.checks.length >= 2 && red.checks.length <= 3, "서버 검증: 위험은 확인할 부분 2~3개와 수정 예시");
  assert(red && !tone(red.reason) && red.reason.endsWith("조항입니다."), `서버 검증: 평가 표현 요약은 사실 요약으로 바꿈 (${red?.reason})`);
  assert(red && red.checks.every((line) => !tone(line) && line.endsWith("확인할 수 있습니다.")), `서버 검증: 확인할 부분 문체 (${red?.checks.join(" / ")})`);
  for (const finding of validated.findings) levelOk(finding, `ai ${finding.color}`);

  for (const file of [
    "src/components/review-view.tsx",
    "src/components/print-report.tsx",
    "src/components/source-pane.tsx",
    "src/components/screen-view.tsx",
    "src/lib/share.ts",
    "src/lib/revision-letter.ts",
    "src/lib/review/prompt.ts",
    "src/lib/review/validate.ts",
    "data/prompts/review-p2.md",
    "data/rules-lite.json",
    "data/suggestions.json",
    "data/loading-tips.json",
  ]) {
    const source = readFileSync(new URL(`../${file}`, import.meta.url), "utf8");
    for (const word of ["고위험", "검토 의견", "확인할 점", "왜 문제인지", "사유"]) assert(!source.includes(word), `${file}에 ${word} 없음`);
  }
  const shellSource = readFileSync(new URL("../src/components/shell.tsx", import.meta.url), "utf8");
  const printSource = readFileSync(new URL("../src/components/print-report.tsx", import.meta.url), "utf8");
  assert(shellSource.includes("법률 자문이 아닌 검토 보조"), "화면 면책 문구 유지");
  assert(printSource.includes("법률 자문이 아닌 검토 보조"), "인쇄본 면책 문구 유지");
  for (const file of [
    "src/components/shell.tsx",
    "src/components/upload-form.tsx",
    "src/components/review-view.tsx",
    "src/components/screen-view.tsx",
    "src/components/print-report.tsx",
  ]) {
    const source = readFileSync(new URL(`../${file}`, import.meta.url), "utf8");
    for (const word of ["AI 초안", "AI 판단", "사람 확인 전", "이 브라우저에만", "(가상)", "가상 샘플", "30초 체험", "동의 없이"]) {
      assert(!source.includes(word), `${file}에 ${word} 없음`);
    }
  }
  assert(revisionLetter({ findings: once.findings.map((finding) => ({ ...finding, color: "green" })), chunks: once.chunks }) === null, "수정 요청 사항 없음");

  const memory = () => {
    const map = new Map<string, string>();
    return {
      get length() {
        return map.size;
      },
      key(index: number) {
        return [...map.keys()][index] ?? null;
      },
      getItem(key: string) {
        return map.get(key) ?? null;
      },
      setItem(key: string, value: string) {
        map.set(key, value);
      },
      removeItem(key: string) {
        map.delete(key);
      },
    };
  };
  const session = memory();
  const local = memory();
  session.setItem("nda-signal:draft", "계약 본문");
  session.setItem("nda-signal:active", "doc-1");
  local.setItem("nda-signal:prefs", "{}");
  const previousSession = globalThis.sessionStorage;
  const previousLocal = globalThis.localStorage;
  Object.assign(globalThis, { sessionStorage: session, localStorage: local });
  const next = resetUploadState();
  Object.assign(globalThis, { sessionStorage: previousSession, localStorage: previousLocal });
  assert(next === "/", "다른 문서 올리기는 업로드로 돌아감");
  assert(session.getItem("nda-signal:draft") === null && session.getItem("nda-signal:active") === null, "문서와 글이 지워짐");
  assert(local.getItem("nda-signal:prefs") === null, "이전 선택도 지워짐");

  assert(groupCountFor(11) === 2, "11개 조항은 두 묶음");
  const groups = splitGroups([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11], 2);
  assert(groups.length === 2 && groups[0]?.length === 6 && groups[1]?.length === 5, "묶음은 병렬로 나뉨");
}
