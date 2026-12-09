import { llmConfig } from "../../config";
import { MAX_CHARS, MAX_FILE_BYTES, MAX_PAGES, MIN_CHARS } from "../../types";
import { extractDocx } from "./docx";
import { pdfMeta } from "./pdf";
import { decodeText, isMostlyText } from "./text";
import { transcribePdf } from "../llm";

export type ExtractResult =
  | { ok: true; text: string; source: "txt" | "md" | "docx" | "pdf-ai"; chars: number; pages?: number; warnings: string[] }
  | { ok: false; status: number; code: string; message: string };

function extOf(name: string) {
  const lower = name.toLowerCase();
  if (lower.endsWith(".docx")) return "docx";
  if (lower.endsWith(".pdf")) return "pdf";
  if (lower.endsWith(".md")) return "md";
  if (lower.endsWith(".txt")) return "txt";
  return "";
}

function finish(text: string, source: "txt" | "md" | "docx" | "pdf-ai", warnings: string[], pages?: number): ExtractResult {
  const clean = text.replace(/\u0000/g, "").trim();
  if (clean.length < MIN_CHARS) {
    return { ok: false, status: 422, code: "extract_failed", message: "글을 읽지 못했어요. 붙여 넣기로 시도해 주세요." };
  }
  if (clean.length > MAX_CHARS) {
    return { ok: false, status: 413, code: "too_long", message: "문서가 너무 길어요. 12,000자 이하로 붙여 넣어 주세요." };
  }
  return { ok: true, text: clean, source, chars: clean.length, pages, warnings };
}

export async function extractUpload(file: File): Promise<ExtractResult> {
  if (file.size > MAX_FILE_BYTES) {
    return { ok: false, status: 413, code: "file_too_large", message: "4MB 이하 파일만 올리거나, 글을 붙여 넣어 주세요." };
  }
  const ext = extOf(file.name);
  if (!ext) return { ok: false, status: 415, code: "unsupported_type", message: "txt, md, pdf, docx만 올릴 수 있어요." };
  const buf = Buffer.from(await file.arrayBuffer());
  const isPdf = buf.subarray(0, 5).toString("latin1") === "%PDF-";
  const isZip = buf.length >= 4 && buf[0] === 0x50 && buf[1] === 0x4b && buf[2] === 0x03 && buf[3] === 0x04;
  if (ext === "pdf" && !isPdf) return { ok: false, status: 415, code: "unsupported_type", message: "pdf 파일 형식이 아니에요." };
  if (ext === "docx" && !isZip) return { ok: false, status: 415, code: "unsupported_type", message: "docx 파일 형식이 아니에요." };
  if ((ext === "txt" || ext === "md") && (isPdf || isZip || !isMostlyText(buf))) {
    return { ok: false, status: 415, code: "unsupported_type", message: "txt, md, pdf, docx만 올릴 수 있어요." };
  }
  if (ext === "txt" || ext === "md") return finish(decodeText(buf), ext, []);
  if (ext === "docx") {
    try {
      const docx = extractDocx(buf);
      return finish(docx.text, "docx", docx.warnings);
    } catch {
      return { ok: false, status: 422, code: "extract_failed", message: "글을 읽지 못했어요. 붙여 넣기로 시도해 주세요." };
    }
  }
  const meta = pdfMeta(buf);
  if (meta.encrypted) return { ok: false, status: 422, code: "extract_failed", message: "암호가 걸린 PDF는 읽을 수 없어요. 글을 붙여 넣어 주세요." };
  if (meta.pages > MAX_PAGES) return { ok: false, status: 413, code: "too_long", message: "30쪽 이하만 올릴 수 있어요. 일부 조항만 붙여 넣어 주세요." };
  if (!llmConfig().live) return { ok: false, status: 422, code: "needs_ai", message: "PDF는 AI 모드에서만 읽을 수 있어요. 글을 붙여 넣어 주세요." };
  const transcribed = await transcribePdf(buf.toString("base64"));
  if (!transcribed.ok) {
    if (transcribed.kind === "timeout") {
      return { ok: false, status: 504, code: "timeout", message: "AI 읽기에 실패했어요. 텍스트로 붙여 넣어 주세요." };
    }
    return { ok: false, status: transcribed.kind === "rate" ? 422 : 502, code: "llm_failed", message: "AI 읽기에 실패했어요. 텍스트로 붙여 넣어 주세요." };
  }
  return finish(transcribed.text, "pdf-ai", ["PDF는 AI가 옮겨 적은 글입니다. 내용을 확인해 주세요."], meta.pages || undefined);
}
