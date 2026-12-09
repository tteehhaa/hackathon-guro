import { maskText } from "./privacy/mask";
import type { Color } from "./types";

type LetterFinding = {
  clause_id: number;
  color: Color;
  quote: string;
  reason: string;
  suggestion: string;
  check: string;
};

type LetterChunk = { id: number; number: string; heading: string };

function oneLine(value: string) {
  return value.replace(/\s+/g, " ").replace(/!/g, "").trim();
}

function clipQuote(quote: string) {
  const clean = oneLine(maskText(quote).text);
  if (clean.length <= 80) return clean;
  return `${clean.slice(0, 79)}…`;
}

function clauseTitle(number: string, heading: string) {
  const article = number.match(/Article\s+(\d+)/i);
  const korean = number.match(/제\s*(\d+)\s*조/);
  const label = article ? `제${article[1]}조` : korean ? `제${korean[1]}조` : number;
  const name = heading.trim();
  return name ? `${label}(${name})` : label;
}

export function revisionLetter(input: { findings: LetterFinding[]; chunks: LetterChunk[] }): string | null {
  const items = input.findings
    .filter((finding) => finding.color === "red" || finding.color === "yellow")
    .sort((a, b) => (a.color === b.color ? a.clause_id - b.clause_id : a.color === "red" ? -1 : 1));
  if (items.length === 0) return null;
  const lines = ["보내주신 비밀유지계약서 검토 후 아래 조항의 수정을 요청드립니다.", ""];
  items.forEach((item, index) => {
    const chunk = input.chunks.find((entry) => entry.id === item.clause_id);
    lines.push(`${index + 1}. ${clauseTitle(chunk?.number ?? `조항 ${item.clause_id}`, chunk?.heading ?? "")}`);
    lines.push(`현행: ${clipQuote(item.quote)}`);
    if (item.color === "red") {
      const suggestion = oneLine(item.suggestion);
      if (suggestion) lines.push(`수정 제안(예시): ${suggestion}`);
      lines.push(`사유: ${oneLine(maskText(item.reason).text)}`);
    } else {
      const ask = oneLine(item.check) || oneLine(maskText(item.reason).text);
      lines.push(`확인 요청: ${ask}`);
    }
    lines.push("");
  });
  lines.push("검토 후 회신 부탁드립니다.");
  return lines.join("\n");
}
