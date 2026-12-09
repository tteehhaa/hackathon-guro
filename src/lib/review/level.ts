import type { Color } from "../types";

/** 확인할 부분 개수: 위험 2~3개, 주의 1개, 양호·판단 보류 0개. */
export const CHECK_LIMIT: Record<Color, { min: number; max: number }> = {
  red: { min: 2, max: 3 },
  yellow: { min: 1, max: 1 },
  green: { min: 0, max: 0 },
  review: { min: 0, max: 0 },
};

function clean(value: string) {
  return value.replace(/\s+/g, " ").trim();
}

/** Older stored results carried a single `check` string; accept both shapes. */
export function checkList(value: unknown): string[] {
  if (Array.isArray(value)) return value.filter((item): item is string => typeof item === "string").map(clean).filter(Boolean);
  if (typeof value === "string" && clean(value)) return [clean(value)];
  return [];
}

/**
 * Keeps only the fields a level shows.
 * 위험: 수정 예시 + 확인할 부분 최대 3개 · 주의: 확인할 부분 1개 · 양호·판단 보류: 조항 요약만.
 */
export function levelFields(color: Color, suggestion: string, checks: unknown = []) {
  const example = clean(suggestion);
  const revision = !example || example === "No change suggested." ? "" : example;
  const list = [...new Set(checkList(checks))].slice(0, CHECK_LIMIT[color].max);
  return { suggestion: color === "red" ? revision : "", checks: list };
}

/** The fields a finding shows at its own level. Reads results saved before `checks` replaced `check`. */
export function shownFields(finding: { color: Color; suggestion: string; checks?: unknown; check?: unknown }) {
  return levelFields(finding.color, finding.suggestion, finding.checks ?? finding.check);
}
