export function normalizeText(input: string): string {
  return input
    .replace(/^\uFEFF/, "")
    .normalize("NFC")
    .replace(/\u00a0/g, " ")
    .replace(/[\u2000-\u200a\u202f\u205f\u3000]/g, " ")
    .replace(/\u2028|\u2029/g, "\n")
    .replace(/\r\n/g, "\n")
    .replace(/\r/g, "\n")
    .replace(/[ \t]+/g, " ")
    .replace(/ +\n/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}
