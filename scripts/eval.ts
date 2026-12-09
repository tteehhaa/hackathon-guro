import { readFileSync } from "node:fs";
import expected from "../data/samples/expected.json" with { type: "json" };
import { screenDocument } from "../src/lib/screen/index";
import { notNdaPanel } from "../src/lib/screen/panel";
import { chunkDocument } from "../src/lib/review/chunk";
import { normalizeText } from "../src/lib/review/normalize";
import { resultCacheKey } from "../src/lib/review/cache-key";
import { revisionLetter } from "../src/lib/revision-letter";
import { maskText } from "../src/lib/privacy/mask";
import { findingsFromRules, summarize } from "../src/lib/review/rules-lite";
import { runFatalTests } from "./test-review";
import type { Color, Role } from "../src/lib/types";

type ExpectedClause = { clause: string; heading: string; colors: Record<Role, Color> };
type ExpectedFile = {
  screening: {
    verdict: string;
    partyStructure?: string;
    ndaTitle?: boolean;
    scoreRange?: [number, number];
    coreClauses: { found: number; total: number; notFound?: string[]; found_ids?: string[] };
    decisiveSignals: string[] | { signal?: string }[];
    clauseCount: number;
    defaultDirection?: string;
    decidedBy?: string;
    contractTypeGuess?: string;
    label?: string;
    confidentialityClauseOnly?: boolean;
    actions?: string[];
  };
  clauses: ExpectedClause[];
  summaryByDirection?: Record<Role, { red: number; yellow: number; green: number; review: number }>;
  missingCard?: string[];
};

const files = ["nda-fair.md", "nda-toxic.md", "not-nda-sales.md", "msa-with-confidentiality.md"] as const;
let failed = 0;

function signalIds(value: ExpectedFile["screening"]["decisiveSignals"]) {
  return value.map((item) => (typeof item === "string" ? item : item.signal ?? ""));
}

function same(a: string[], b: string[]) {
  return [...a].sort().join("|") === [...b].sort().join("|");
}

function check(name: string, ok: boolean, detail: string) {
  if (!ok) failed += 1;
  console.log(`${ok ? "PASS" : "FAIL"}  ${name}  ${detail}`);
}

for (const file of files) {
  const spec = (expected as unknown as Record<string, ExpectedFile>)[file];
  if (!spec) {
    check(file, false, "expected missing");
    continue;
  }
  const text = readFileSync(new URL(`../data/samples/${file}`, import.meta.url), "utf8");
  const report = screenDocument(text);
  const screen = spec.screening;
  const notFound = report.coreClauses.items.filter((item) => !item.found).map((item) => item.id);
  const foundIds = report.coreClauses.items.filter((item) => item.found).map((item) => item.id);
  const screeningOk =
    report.isNda.verdict === screen.verdict &&
    report.clauseCount === screen.clauseCount &&
    report.coreClauses.found === screen.coreClauses.found &&
    report.coreClauses.total === screen.coreClauses.total &&
    (screen.ndaTitle === undefined || report.ndaTitle === screen.ndaTitle) &&
    (screen.partyStructure === undefined || report.partyStructure === screen.partyStructure) &&
    (screen.defaultDirection === undefined || report.estimatedRole.value === screen.defaultDirection) &&
    (screen.decidedBy === undefined || report.isNda.decidedBy === screen.decidedBy) &&
    (screen.contractTypeGuess === undefined || report.contractTypeGuess.type === screen.contractTypeGuess) &&
    (screen.label === undefined || report.contractTypeGuess.label === screen.label) &&
    (screen.confidentialityClauseOnly === undefined || report.confidentialityClauseOnly === screen.confidentialityClauseOnly) &&
    (screen.scoreRange === undefined || (report.isNda.score >= screen.scoreRange[0] && report.isNda.score <= screen.scoreRange[1])) &&
    (screen.coreClauses.notFound === undefined || same(notFound, screen.coreClauses.notFound)) &&
    (screen.coreClauses.found_ids === undefined || same(foundIds, screen.coreClauses.found_ids)) &&
    same(report.decisiveSignals.map((signal) => signal.signal), signalIds(screen.decisiveSignals)) &&
    (screen.actions === undefined || same(report.actions, screen.actions)) &&
    (spec.missingCard === undefined || same(report.missing.map((item) => item.item), spec.missingCard));
  check(
    `${file} screening`,
    screeningOk,
    `verdict=${report.isNda.verdict} by=${report.isNda.decidedBy} score=${report.isNda.score} core=${report.coreClauses.found}/${report.coreClauses.total} signals=${report.decisiveSignals.map((signal) => signal.signal).join(",") || "-"}`,
  );

  if (spec.clauses.length === 0) continue;
  const only = file.startsWith("msa");
  const ruled = findingsFromRules(text, "receiving", "rules", only);
  let colorsOk = true;
  const colorNotes: string[] = [];
  for (const clause of spec.clauses) {
    const chunk = ruled.chunks.find((item) => item.number === clause.clause);
    const finding = ruled.findings.find((item) => item.clause_id === chunk?.id);
    const headingOk = chunk?.heading === clause.heading;
    const colorOk = finding && (["disclosing", "receiving", "mutual"] as Role[]).every((role) => finding.colors[role] === clause.colors[role]);
    if (!chunk || !finding || !headingOk || !colorOk) {
      colorsOk = false;
      colorNotes.push(`${clause.clause} got ${chunk?.heading ?? "?"} ${finding ? `${finding.colors.disclosing}/${finding.colors.receiving}/${finding.colors.mutual}` : "missing"}`);
    }
  }
  if (spec.summaryByDirection) {
    for (const role of ["disclosing", "receiving", "mutual"] as Role[]) {
      const summary = summarize(ruled.findings, role);
      const want = spec.summaryByDirection[role];
      if (!want || summary.red !== want.red || summary.yellow !== want.yellow || summary.green !== want.green || summary.review !== want.review) {
        colorsOk = false;
        colorNotes.push(`${role} ${summary.red}/${summary.yellow}/${summary.green}/${summary.review}`);
      }
    }
  }
  check(`${file} colors`, colorsOk, colorNotes.join("; ") || `${spec.clauses.length} clauses`);
}

function plainPaste(text: string) {
  return text.replace(/^#+\s+.*\n/gm, "").replace(/^Article \d+\.[^\n]*\n/gm, "").replace(/\n{3,}/g, "\n\n").trim();
}

const msaPlain = plainPaste(readFileSync(new URL("../data/samples/msa-with-confidentiality.md", import.meta.url), "utf8"));
const msaPlainReport = screenDocument(msaPlain);
check(
  "pasted service contract",
  msaPlainReport.isNda.verdict === "not_nda" &&
    msaPlainReport.contractTypeGuess.label === "용역계약서입니다. NDA만 검토합니다." &&
    msaPlainReport.clauseCount > 1,
  `verdict=${msaPlainReport.isNda.verdict} label=${msaPlainReport.contractTypeGuess.label} clauses=${msaPlainReport.clauseCount} signals=${msaPlainReport.decisiveSignals.map((signal) => signal.signal).join(",")}`,
);

function assertNotNdaScreen(name: string, report: ReturnType<typeof screenDocument>) {
  const panel = notNdaPanel(report);
  if (!panel) {
    check(name, false, "panel missing");
    return;
  }
  const visible = `${panel.verdict}\n${panel.primaryLabel}`;
  const blocked = ["주는 쪽", "받는 쪽", "쌍방", "방향", "서명 전 검토", "상대방 수정 요청", "내부 보고", "비밀유지 조항만 검토", "그래도 NDA로 검토", "검토 시작"];
  check(
    name,
    panel.showDirection === false &&
      panel.showPurpose === false &&
      panel.showOverride === false &&
      panel.showReviewStart === false &&
      panel.showClauseOnly === false &&
      panel.primaryLabel === "다른 문서 올리기" &&
      panel.href === "/" &&
      blocked.every((label) => !visible.includes(label)),
    panel.verdict,
  );
}

assertNotNdaScreen("sales screen hides review controls", screenDocument(readFileSync(new URL("../data/samples/not-nda-sales.md", import.meta.url), "utf8")));
assertNotNdaScreen("pasted service screen hides review controls", msaPlainReport);

const toxicPlain = plainPaste(readFileSync(new URL("../data/samples/nda-toxic.md", import.meta.url), "utf8"));
const toxicPlainReport = screenDocument(toxicPlain);
check(
  "pasted unnumbered nda",
  toxicPlainReport.isNda.verdict === "nda" && toxicPlainReport.clauseCount > 1 && !toxicPlainReport.contractTypeGuess.label?.includes("구조"),
  `verdict=${toxicPlainReport.isNda.verdict} clauses=${toxicPlainReport.clauseCount}`,
);

function reviewSignature(text: string) {
  const ruled = findingsFromRules(text, "receiving", "rules");
  const letter = revisionLetter({ findings: ruled.findings, chunks: ruled.chunks });
  return JSON.stringify({
    ids: ruled.chunks.map((chunk) => chunk.stableId),
    levels: ruled.findings.map((finding) => [finding.clause_id, finding.color, finding.colors, finding.issue_type]),
    summary: summarize(ruled.findings, "receiving"),
    letter,
  });
}

const pasted = [
  ["nda-fair.md", readFileSync(new URL("../data/samples/nda-fair.md", import.meta.url), "utf8")],
  ["nda-toxic.md", readFileSync(new URL("../data/samples/nda-toxic.md", import.meta.url), "utf8")],
  ["not-nda-sales.md", readFileSync(new URL("../data/samples/not-nda-sales.md", import.meta.url), "utf8")],
  ["msa-with-confidentiality.md", readFileSync(new URL("../data/samples/msa-with-confidentiality.md", import.meta.url), "utf8")],
  ["pasted-service", msaPlain],
  ["pasted-toxic", toxicPlain],
] as const;
let determinismOk = true;
let compared = 0;
for (const [, text] of pasted) {
  const base = reviewSignature(text);
  const variants = [
    text,
    `\uFEFF${text.replace(/\n/g, "\r\n")}`,
    text.replace(/\n\n/g, "\n\n\n\n"),
    text.replace(/ /g, "  "),
    text.normalize("NFD"),
  ];
  for (const variant of variants) {
    for (let run = 0; run < 5; run += 1) {
      compared += 1;
      if (reviewSignature(variant) !== base) determinismOk = false;
    }
  }
  if (resultCacheKey(text, "receiving", "sign") !== resultCacheKey(`\uFEFF${text.replace(/\n/g, "\r\n")}`, "receiving", "sign")) determinismOk = false;
  if (chunkDocument(normalizeText(text))[0]?.stableId !== chunkDocument(normalizeText(`\uFEFF${text}`))[0]?.stableId) determinismOk = false;
}
const company = "Harbor Lane Foods Co. called Harbor Lane Foods Co.";
const maskedCompany = maskText(company).text.match(/\[당사자[0-9a-f]{8}\]/g) ?? [];
check(
  "rules determinism x5",
  determinismOk && maskedCompany.length === 2 && maskedCompany[0] === maskedCompany[1] && maskText("Harbor Lane Foods Co.").text.includes(maskedCompany[0] ?? "missing"),
  `${compared} comparisons, identical=${determinismOk}, mask=${maskedCompany[0] ?? "none"}`,
);
console.log(process.env.REVIEW_LLM_API_KEY ? "live gemini: key present, separate 3x run required" : "live gemini: no REVIEW_LLM_API_KEY, 0 live calls, clause-level diffs not measured");

try {
  runFatalTests();
  check("fatal + docx + fingerprint", true, "I2 I3 I7 and four fatal names");
} catch (error) {
  check("fatal + docx + fingerprint", false, error instanceof Error ? error.message : "error");
}

console.log(failed === 0 ? "\neval passed" : `\neval failed ${failed}`);
process.exit(failed === 0 ? 0 : 1);
