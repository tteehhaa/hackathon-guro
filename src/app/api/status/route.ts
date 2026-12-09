import { connection } from "next/server";
import { llmConfig } from "@/lib/config";
import { json } from "@/lib/http";
import { AI_NOTICE, DISCLAIMER, MAX_CHARS, MAX_FILE_BYTES, MAX_PAGES } from "@/lib/types";

export async function GET() {
  await connection();
  const config = llmConfig();
  return json({
    llm: config.live ? "live" : "mock",
    pdf: config.live,
    docx: true,
    accept: [".txt", ".md", ".pdf", ".docx"],
    limits: { maxChars: MAX_CHARS, maxFileBytes: MAX_FILE_BYTES, maxPages: MAX_PAGES },
    disclaimer: DISCLAIMER,
    aiNotice: AI_NOTICE,
  });
}
