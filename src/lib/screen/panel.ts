import type { ScreenReport } from "../types";

export function notNdaPanel(report: ScreenReport) {
  if (report.isNda.verdict !== "not_nda") return null;
  return {
    verdict: report.contractTypeGuess.label ?? "NDA가 아닙니다. NDA만 검토합니다.",
    showDirection: false,
    showPurpose: false,
    showOverride: false,
    showReviewStart: false,
    showClauseOnly: false,
    primaryLabel: "다른 문서 올리기",
    href: "/",
  };
}
