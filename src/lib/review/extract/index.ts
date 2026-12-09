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
    return { ok: false, status: 422, code: "extract_failed", message: "파일을 읽지 못했습니다. 본문을 붙여 넣어 주십시오." };
  }
  if (clean.length > MAX_CHARS) {
    return { ok: false, status: 413, code: "too_long", message: "본문은 12,000자 이하로 입력해 주십시오." };
  }
  return { ok: true, text: clean, source, chars: clean.length, pages, warnings };
}

export async function extractUpload(file: File): Promise<ExtractResult> {
  if (file.size > MAX_FILE_BYTES) {
    return { ok: false, status: 413, code: "file_too_large", message: "4MB 이하 파일만 올릴 수 있습니다. 본문을 붙여 넣어 주십시오." };
  }
  const ext = extOf(file.name);
  if (!ext) return { ok: false, status: 415, code: "unsupported_type", message: "txt, md, pdf, docx 파일만 올릴 수 있습니다." };
  const buf = Buffer.from(await file.arrayBuffer());
  const isPdf = buf.subarray(0, 5).toString("latin1") === "%PDF-";
  const isZip = buf.length >= 4 && buf[0] === 0x50 && buf[1] === 0x4b && buf[2] === 0x03 && buf[3] === 0x04;
  if (ext === "pdf" && !isPdf) return { ok: false, status: 415, code: "unsupported_type", message: "pdf 파일 형식이 아니에요." };
  if (ext === "docx" && !isZip) return { ok: false, status: 415, code: "unsupported_type", message: "docx 파일 형식이 아니에요." };
  if ((ext === "txt" || ext === "md") && (isPdf || isZip || !isMostlyText(buf))) {
    return { ok: false, status: 415, code: "unsupported_type", message: "txt, md, pdf, docx 파일만 올릴 수 있습니다." };
  }
  if (ext === "txt" || ext === "md") return finish(decodeText(buf), ext, []);
  if (ext === "docx") {
    try {
      const docx = extractDocx(buf);
      return finish(docx.text, "docx", docx.warnings);
    } catch {
      return { ok: false, status: 422, code: "extract_failed", message: "파일을 읽지 못했습니다. 본문을 붙여 넣어 주십시오." };
    }
  }
  const meta = pdfMeta(buf);
  if (meta.encrypted) return { ok: false, status: 422, code: "extract_failed", message: "암호가 설정된 PDF는 읽을 수 없습니다. 본문을 붙여 넣어 주십시오." };
  if (meta.pages > MAX_PAGES) return { ok: false, status: 413, code: "too_long", message: "30쪽 이하 문서만 올릴 수 있습니다. 필요한 조항을 붙여 넣어 주십시오." };
  if (!llmConfig().live) return { ok: false, status: 422, code: "needs_ai", message: "현재 PDF는 지원하지 않습니다. 본문을 붙여 넣어 주십시오." };
  const transcribed = await transcribePdf(buf.toString("base64"));
  if (!transcribed.ok) {
    if (transcribed.kind === "timeout") {
      return { ok: false, status: 504, code: "timeout", message: "PDF를 읽지 못했습니다. 본문을 붙여 넣어 주십시오." };
    }
    return { ok: false, status: transcribed.kind === "rate" ? 422 : 502, code: "llm_failed", message: "PDF를 읽지 못했습니다. 본문을 붙여 넣어 주십시오." };
  }
  return finish(transcribed.text, "pdf-ai", ["PDF에서 추출한 본문입니다. 원본과 대조해 주십시오."], meta.pages || undefined);
}
