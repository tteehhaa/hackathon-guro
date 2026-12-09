import { sha256Hex } from "../sha256";

export type Chunk = {
  id: number;
  stableId: string;
  number: string;
  heading: string;
  text: string;
  body: string;
  start: number;
  end: number;
};

const SPLIT =
  /(?:^|\n)[ \t]*(Article[ \t]+(\d+)\.[ \t]*([^\n]*)|제[ \t]*(\d+)[ \t]*조[ \t]*(?:\(([^\n)]*)\))?)/g;

function pushPlain(text: string, start: number, end: number, out: { text: string; start: number; end: number }[]) {
  const raw = text.slice(start, end);
  const trimmed = raw.trim();
  if (!trimmed) return;
  const offset = start + raw.indexOf(trimmed);
  if (trimmed.length <= 480) {
    out.push({ text: trimmed, start: offset, end: offset + trimmed.length });
    return;
  }
  const sentences = trimmed.match(/\S[\s\S]*?(?:[.?!。](?=\s|$)|\s*$)/g) ?? [trimmed];
  let buf = "";
  let bufStart = offset;
  let consumed = 0;
  for (const sentence of sentences) {
    const piece = sentence.trim();
    if (!piece) continue;
    if (buf && buf.length + piece.length > 480) {
      out.push({ text: buf, start: bufStart, end: bufStart + buf.length });
      bufStart = offset + trimmed.indexOf(piece, consumed);
      buf = piece;
    } else if (!buf) {
      bufStart = offset + trimmed.indexOf(piece, consumed);
      buf = piece;
    } else {
      buf = `${buf} ${piece}`;
    }
    consumed += sentence.length;
  }
  if (buf) out.push({ text: buf, start: bufStart, end: bufStart + buf.length });
}

function chunkPlain(text: string): Chunk[] {
  const parts: { text: string; start: number; end: number }[] = [];
  let last = 0;
  for (const match of text.matchAll(/\n\s*\n/g)) {
    pushPlain(text, last, match.index ?? last, parts);
    last = (match.index ?? last) + match[0].length;
  }
  pushPlain(text, last, text.length, parts);
  if (parts.length === 0) {
    const body = text.trim();
    return stamp([{ id: 1, number: "문단 1", heading: "본문", text: body, body, start: 0, end: text.length }]);
  }
  return stamp(parts.map((part, index) => ({
    id: index + 1,
    number: `문단 ${index + 1}`,
    heading: part.text.split("\n")[0]?.trim().slice(0, 40) || "본문",
    text: part.text,
    body: part.text,
    start: part.start,
    end: part.end,
  })));
}

export function chunkDocument(text: string): Chunk[] {
  const matches = [...text.matchAll(SPLIT)];
  if (matches.length === 0) return chunkPlain(text);
  const chunks: Omit<Chunk, "stableId">[] = [];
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
  return stamp(chunks);
}

function stamp(chunks: Omit<Chunk, "stableId">[]): Chunk[] {
  return chunks.map((chunk, index) => {
    const id = index + 1;
    return { ...chunk, id, stableId: `${id}:${sha256Hex(chunk.text).slice(0, 12)}` };
  });
}
