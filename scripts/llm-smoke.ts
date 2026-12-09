import { llmConfig } from "../src/lib/config";
import { generateReview } from "../src/lib/review/llm";
import { chunkDocument } from "../src/lib/review/chunk";

const started = Date.now();
const config = llmConfig();
if (!config.key) {
  console.log("skip no key");
  process.exit(0);
}
const text = "Article 1. Sample\nConfidential Information means non-public notes.\n\nArticle 2. Care\nThe Receiving Party shall not disclose Confidential Information.";
const chunks = chunkDocument(text);
const result = await generateReview("receiving", chunks, 30000);
console.log(
  JSON.stringify({
    status: result.status,
    model: config.model,
    ms: Date.now() - started,
    parsed: result.ok ? safeCount(result.text) : 0,
    ok: result.ok,
  }),
);

function safeCount(text: string) {
  try {
    const parsed = JSON.parse(text) as { findings?: unknown[] };
    return parsed.findings?.length ?? 0;
  } catch {
    return 0;
  }
}
