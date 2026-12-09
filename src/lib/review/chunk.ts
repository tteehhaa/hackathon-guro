export type Chunk = {
  id: number;
  number: string;
  heading: string;
  text: string;
  body: string;
  start: number;
  end: number;
};

const SPLIT =
  /(?:^|\n)[ \t]*(Article[ \t]+(\d+)\.[ \t]*([^\n]*)|제[ \t]*(\d+)[ \t]*조[ \t]*(?:\(([^\n)]*)\))?)/g;

export function chunkDocument(text: string): Chunk[] {
  const matches = [...text.matchAll(SPLIT)];
  if (matches.length === 0) {
    const body = text.trim();
    return [
      {
        id: 1,
        number: "본문",
        heading: "본문",
        text: body,
        body,
        start: 0,
        end: text.length,
      },
    ];
  }
  const chunks: Chunk[] = [];
  for (let i = 0; i < matches.length; i++) {
    const match = matches[i];
    if (!match) continue;
    const rawStart = match.index ?? 0;
    const lineStart = text[rawStart] === "\n" ? rawStart + 1 : rawStart;
    const next = matches[i + 1]?.index ?? text.length;
    const slice = text.slice(lineStart, next).replace(/\s+$/, "");
    const number = match[2] ? `Article ${match[2]}` : `제${match[4]}조`;
    const heading = (match[2] ? match[3] : match[5] || "").trim().replace(/[.\s]+$/, "");
    const nl = slice.indexOf("\n");
    const body = (nl >= 0 ? slice.slice(nl + 1) : "").trim();
    chunks.push({
      id: i + 1,
      number,
      heading,
      text: slice,
      body,
      start: lineStart,
      end: next,
    });
  }
  return chunks;
}
