import { readFileSync } from "node:fs";
import expected from "../data/samples/expected.json" with { type: "json" };
import { screenDocument } from "../src/lib/screen/index";
import { notNdaPanel } from "../src/lib/screen/panel";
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

try {
  runFatalTests();
  check("fatal + docx + fingerprint", true, "I2 I3 I7 and four fatal names");
} catch (error) {
  check("fatal + docx + fingerprint", false, error instanceof Error ? error.message : "error");
}

console.log(failed === 0 ? "\neval passed" : `\neval failed ${failed}`);
process.exit(failed === 0 ? 0 : 1);
