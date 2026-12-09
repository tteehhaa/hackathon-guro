const EXAMPLE = /(?:such as|including but not limited to|for example|예를 들어)[\s\S]*$/i;

export function stripExamples(text: string): string {
  return text
    .split("\n")
    .map((line) => line.replace(EXAMPLE, ""))
    .join("\n");
}

export function includesTerm(text: string, term: string): boolean {
  if (!term || term === "*") return term === "*";
  if (term.toLowerCase() === "exclusive jurisdiction") {
    return /(?<!non-)exclusive jurisdiction/i.test(text);
  }
  if (/[가-힣]/.test(term) || term.includes(" ")) {
    return text.toLowerCase().includes(term.toLowerCase());
  }
  const escaped = term.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const plural = /s$/i.test(term) ? "" : "s?";
  return new RegExp(`(?:^|[^a-z0-9])${escaped}${plural}(?:[^a-z0-9]|$)`, "i").test(text);
}

export function firstHit(text: string, terms: string[]): string | null {
  for (const term of terms) {
    if (includesTerm(text, term)) return term;
  }
  return null;
}

export function excerptAt(text: string, term: string, max = 80): string {
  const lower = text.toLowerCase();
  const needle = term.toLowerCase();
  let at = lower.indexOf(needle);
  if (at < 0) {
    const loose = needle.replace(/s\b/, "");
    at = lower.indexOf(loose);
  }
  if (at < 0) at = 0;
  const slice = text.slice(at, at + max).split("\n")[0] ?? "";
  return slice.trimEnd().slice(0, max);
}
