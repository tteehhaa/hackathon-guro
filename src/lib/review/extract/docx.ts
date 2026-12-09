import { readZipEntry } from "./zip";

function decodeEntities(value: string) {
  return value
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&#(\d+);/g, (_all, num: string) => String.fromCodePoint(Number(num)))
    .replace(/&#x([0-9a-f]+);/gi, (_all, hex: string) => String.fromCodePoint(parseInt(hex, 16)));
}

export function extractDocx(buf: Buffer): { text: string; warnings: string[] } {
  const xml = readZipEntry(buf, "word/document.xml").toString("utf8");
  const warnings: string[] = [];
  const counts = [0, 0, 0, 0];
  let numbered = false;
  const lines = xml.split(/<\/w:p>/).map((paragraph) => {
    const hasNum = /<w:numPr[\s>]/.test(paragraph);
    const level = Number(paragraph.match(/<w:ilvl[^>]*w:val="(\d+)"/)?.[1] ?? 0);
    const text = decodeEntities(
      paragraph
        .replace(/<w:tab\/>/g, "\t")
        .replace(/<w:br\/>/g, "\n")
        .replace(/<[^>]+>/g, ""),
    ).trim();
    if (!text) return "";
    if (hasNum && !/^\d/.test(text)) {
      numbered = true;
      if (level <= 0) {
        counts[0] = (counts[0] ?? 0) + 1;
        counts[1] = 0;
        return `${counts[0]}. ${text}`;
      }
      if (level === 1) {
        counts[1] = (counts[1] ?? 0) + 1;
        return `${counts[0]}.${counts[1]} ${text}`;
      }
      return `- ${text}`;
    }
    return text;
  });
  if (numbered) warnings.push("Word 자동 번호는 추정입니다");
  const text = lines.filter((line, index, all) => line || all[index - 1]).join("\n").trim();
  if (text.length < 1) throw new Error("empty");
  return { text, warnings };
}
